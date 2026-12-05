from typing import Any

from fastapi import APIRouter, Depends, Request, status
from psycopg import sql

from ..auth import Caller, get_caller
from ..db import Database
from ..errors import ApiProblem, not_found
from ..leads_sql import SELECT, as_uuid, digits, get_lead, like_pattern, query_text, to_lead
from ..schemas import MAX_SEARCH, Channel, Lead, LeadInput
from .clients import client_exists

router = APIRouter(tags=["leads"])


def _db(request: Request) -> Database:
    db: Database = request.app.state.db
    return db


@router.get("/leads", response_model=list[Lead], operation_id="listLeads")
def list_leads(
    request: Request,
    stage_id: str | None = None,
    agent_id: str | None = None,
    channel: Channel | None = None,
    development_id: str | None = None,
    unit_id: str | None = None,
    q: str | None = None,
    caller: Caller = Depends(get_caller),
) -> list[Lead]:
    """Leads de la organización con filtros. Todos los asesores ven todos los leads."""
    text = query_text(q, "q", "Búsqueda", MAX_SEARCH)
    where: list[sql.Composable] = []
    params: list[Any] = []
    # An id filter that is not a UUID cannot match anything.
    for column, value in (("stage_id", stage_id), ("unit_id", unit_id)):
        if value is not None:
            parsed = as_uuid(value)
            if parsed is None:
                return []
            where.append(sql.SQL("{} = %s").format(sql.Identifier("l", column)))
            params.append(parsed)
    if agent_id is not None:
        if agent_id == "none":
            where.append(sql.SQL("l.assigned_agent_id is null"))
        else:
            parsed = as_uuid(agent_id)
            if parsed is None:
                return []
            where.append(sql.SQL("l.assigned_agent_id = %s"))
            params.append(parsed)
    if channel is not None:
        where.append(sql.SQL("l.channel = %s"))
        params.append(channel)
    if development_id is not None:
        parsed = as_uuid(development_id)
        if parsed is None:
            return []
        # Leads on a unit of the development count as leads of the development.
        where.append(sql.SQL("(l.development_id = %s or u.development_id = %s)"))
        params += [parsed, parsed]
    if text:
        cond = [sql.SQL("c.name ilike %s")]
        params.append(like_pattern(text))
        if digits(text):
            cond.append(sql.SQL("c.phone_normalized like %s"))
            params.append(like_pattern(digits(text)))
        where.append(sql.SQL("({})").format(sql.SQL(" or ").join(cond)))
    query = sql.SQL("{} {} order by l.updated_at desc").format(
        SELECT, sql.SQL("where {}").format(sql.SQL(" and ").join(where)) if where else sql.SQL("")
    )
    with _db(request).member_tx(caller) as conn:
        rows = conn.execute(query, params).fetchall()
    return [to_lead(r) for r in rows]


@router.post("/leads", response_model=Lead, status_code=status.HTTP_201_CREATED, operation_id="createLead")
def create_lead(body: LeadInput, request: Request, caller: Caller = Depends(get_caller)) -> Lead:
    with _db(request).member_tx(caller) as conn:
        # Another organization's client or property is "not found", not a validation error (contract: 404).
        if not client_exists(conn, body.client_id):
            raise not_found()
        unit = as_uuid(body.unit_id) if body.unit_id else None
        unit_row = None
        if body.unit_id:
            if unit is not None:
                unit_row = conn.execute("select development_id from public.units where id = %s", (unit,)).fetchone()
            if unit_row is None:
                raise not_found()
        dev = as_uuid(body.development_id) if body.development_id else None
        if body.development_id and (
            dev is None or not conn.execute("select 1 from public.developments where id = %s", (dev,)).fetchone()
        ):
            raise not_found()
        # Both given: the unit must be one of the development's (contract), or the lead
        # would show the unit and still be listed under another development.
        if unit_row is not None and dev is not None and unit_row["development_id"] != dev:
            raise ApiProblem(422, "La unidad no es de ese desarrollo", "invalid")
        stage = as_uuid(body.stage_id) if body.stage_id else None
        if body.stage_id and (
            stage is None or not conn.execute("select 1 from public.stages where id = %s", (stage,)).fetchone()
        ):
            raise ApiProblem(422, "Etapa inválida", "invalid")
        # An agent's lead is always theirs (the database ignores what they send), so only
        # an admin's choice is checked here.
        agent = as_uuid(body.assigned_agent_id) if body.assigned_agent_id else None
        if body.assigned_agent_id and agent is None and caller.org_role != "agent":
            raise ApiProblem(422, "Asesor inválido", "invalid")
        # The database sets the first stage when none is given, assigns an agent to their own lead
        # and rejects assigning someone who is not an active member (check_assignable).
        row = conn.execute(
            """
            insert into public.leads
              (client_id, unit_id, development_id, channel, operation, stage_id, assigned_agent_id, created_via)
            values (%s, %s, %s, %s, %s, %s, %s, %s)
            returning id
            """,
            (body.client_id, unit, dev, body.channel, body.operation, stage, agent, body.created_via),
        ).fetchone()
        if row is None:  # an insert ... returning always gives the row
            raise RuntimeError("insert into leads returned nothing")
        lead_id = row["id"]
        if body.note:
            # The first note is an interaction, in the same transaction as the lead.
            conn.execute(
                """
                insert into public.interactions (lead_id, type_id, author_id, body)
                select %s, t.id, auth.uid(), %s from public.interaction_types t where t.key = 'nota'
                """,
                (lead_id, body.note),
            )
        lead = get_lead(conn, lead_id)
    if lead is None:  # just inserted in this transaction: visible to its author
        raise RuntimeError("the new lead is not visible")
    return lead


@router.get("/leads/{lead_id}", response_model=Lead, operation_id="getLead")
def get_lead_route(lead_id: str, request: Request, caller: Caller = Depends(get_caller)) -> Lead:
    lid = as_uuid(lead_id)
    if lid is None:
        raise not_found()
    with _db(request).member_tx(caller) as conn:
        lead = get_lead(conn, lid)
    if lead is None:
        raise not_found()
    return lead
