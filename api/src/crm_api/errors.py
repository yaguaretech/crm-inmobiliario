"""Errors as application/problem+json (contract schema `Problem`), with titles in Spanish.

The database applies the business rules (RLS and triggers), so most errors start as a Postgres
error. Mapping (api/README.md):

| SQLSTATE | Answer |
|---|---|
| 23505 on clients_org_phone_key | 409 duplicate_phone |
| 42501 (RLS or a trigger) | 403 forbidden |
| 23503, 23514 | 422 invalid |
| P0002 | 404 not_found |
| connection errors, 57014 / 55P03 / 25P04 (statement, lock or transaction timeout) | 503 unavailable |
| anything else | 500, details only in the log |

A message reaches the user only when it comes from a RAISE of our own functions (they are
written in Spanish for that); a constraint or RLS message names tables, so it gets a generic title.
"""

import logging
from typing import Any

import psycopg
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg_pool import PoolTimeout
from starlette.exceptions import HTTPException as StarletteHTTPException

from .schemas import UserInputError

log = logging.getLogger("crm_api")

PROBLEM = "application/problem+json"


class ApiProblem(Exception):
    def __init__(
        self, status: int, title: str, code: str, detail: str | None = None, headers: dict[str, str] | None = None
    ):
        super().__init__(title)
        self.status = status
        self.title = title
        self.code = code
        self.detail = detail
        self.headers = headers


def unauthorized() -> ApiProblem:
    return ApiProblem(
        401, "Tu sesión venció. Volvé a ingresar.", "unauthorized", headers={"WWW-Authenticate": "Bearer"}
    )


def no_membership() -> ApiProblem:
    return ApiProblem(403, "Tu usuario no tiene una inmobiliaria asignada. Pedíselo al admin.", "no_membership")


def not_found() -> ApiProblem:
    return ApiProblem(404, "No lo encontramos", "not_found")


def unavailable() -> ApiProblem:
    return ApiProblem(503, "El servicio no está disponible. Probá de nuevo en un rato.", "unavailable")


def problem_response(p: ApiProblem) -> JSONResponse:
    body: dict[str, Any] = {"type": "about:blank", "title": p.title, "status": p.status, "code": p.code}
    if p.detail is not None:
        body["detail"] = p.detail
    return JSONResponse(body, status_code=p.status, media_type=PROBLEM, headers=p.headers)


def _own_raise(e: psycopg.Error) -> str | None:
    """The message of a RAISE in one of our PL/pgSQL functions, else None.

    The context's first line is the innermost frame: "PL/pgSQL function app.f(uuid) line 7 at RAISE"
    (translated when the server's lc_messages is not English, but it still ends in RAISE).
    """
    context = e.diag.context or ""
    first = context.splitlines()[0].strip() if context else ""
    if first.endswith("RAISE") and (" app." in first or " public." in first):
        return e.diag.message_primary
    return None


def from_database(e: psycopg.Error) -> ApiProblem:
    state = e.sqlstate or ""
    own = _own_raise(e)
    if state == "23505" and e.diag.constraint_name == "clients_org_phone_key":
        return ApiProblem(409, "Ya existe un cliente con ese teléfono", "duplicate_phone")
    if state == "42501":
        return ApiProblem(403, own or "No tenés permiso para hacer esto", "forbidden")
    if state in ("23503", "23514"):
        return ApiProblem(422, own or "Revisá los datos: hay un valor que no es válido", "invalid")
    if state == "P0002":
        return not_found()
    raise e


def install(app: FastAPI) -> None:
    @app.exception_handler(ApiProblem)
    async def _problem(_: Request, e: ApiProblem) -> JSONResponse:
        return problem_response(e)

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, e: RequestValidationError) -> JSONResponse:
        errors = e.errors()
        fields = sorted({".".join(str(x) for x in err.get("loc", ())[1:]) or "body" for err in errors})
        # A message written for the user (schemas.UserInputError) becomes the title; any other
        # validation error keeps the generic one (pydantic's own messages are in English).
        own = next(
            (err["ctx"]["error"] for err in errors if isinstance(err.get("ctx", {}).get("error"), UserInputError)), None
        )
        title = str(own) if own is not None else "Revisá los datos enviados"
        return problem_response(ApiProblem(422, title, "invalid", detail=", ".join(fields)))

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, e: StarletteHTTPException) -> JSONResponse:
        if e.status_code == 404:
            return problem_response(not_found())
        if e.status_code == 405:
            return problem_response(ApiProblem(405, "Método no permitido", "method_not_allowed"))
        # Any other status Starlette raises: keep it, with a code of the contract's stable list.
        code = "internal" if e.status_code >= 500 else "invalid"
        return problem_response(ApiProblem(e.status_code, "No pudimos procesar el pedido", code))

    @app.exception_handler(psycopg.Error)
    async def _database(request: Request, e: psycopg.Error) -> JSONResponse:
        if e.sqlstate in ("57014", "55P03", "25P04"):
            log.warning(
                "statement, lock or transaction timeout (%s) on %s %s", e.sqlstate, request.method, request.url.path
            )
            return problem_response(unavailable())
        if isinstance(e, psycopg.OperationalError):
            log.exception("database unavailable on %s %s", request.method, request.url.path)
            return problem_response(unavailable())
        try:
            return problem_response(from_database(e))
        except psycopg.Error:
            log.exception("unmapped database error on %s %s", request.method, request.url.path)
            return problem_response(ApiProblem(500, "Algo salió mal. Probá de nuevo.", "internal"))

    @app.exception_handler(PoolTimeout)
    async def _pool(request: Request, _: PoolTimeout) -> JSONResponse:
        log.exception("no database connection available on %s %s", request.method, request.url.path)
        return problem_response(unavailable())

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, _: Exception) -> JSONResponse:
        log.exception("unhandled error on %s %s", request.method, request.url.path)
        return problem_response(ApiProblem(500, "Algo salió mal. Probá de nuevo.", "internal"))
