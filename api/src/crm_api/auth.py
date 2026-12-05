"""The caller, from the Supabase JWT. The organization and role always come from the token,
never from the path, the body or the subdomain (docs/adr/001-multi-tenant.md)."""

import uuid
from dataclasses import dataclass
from typing import Any, Protocol

import jwt
from fastapi import Request

from .errors import unauthorized, unavailable
from .settings import Settings

# Supabase signs with asymmetric keys (ES256 today; RS256 is the other option it offers).
# HS256 is left out on purpose: the legacy anon and service keys are HS256 JWTs and must not pass as a user.
ALGORITHMS = ["ES256", "RS256"]


class TokenVerifier(Protocol):
    def verify(self, token: str) -> dict[str, Any]: ...


class JwksVerifier:
    """Checks signature, issuer, audience and expiry against the project's published public keys."""

    def __init__(self, settings: Settings):
        self._issuer = settings.auth_url
        self._audience = settings.jwt_audience
        self._keys = jwt.PyJWKClient(settings.jwks_url, cache_keys=True, lifespan=3600, timeout=5)

    def verify(self, token: str) -> dict[str, Any]:
        try:
            key = self._keys.get_signing_key_from_jwt(token)
        except jwt.PyJWKClientConnectionError as e:
            # Infrastructure, not the user's fault: do not send them back to the login.
            raise unavailable() from e
        except (jwt.PyJWKClientError, jwt.InvalidTokenError) as e:
            raise unauthorized() from e
        try:
            claims: dict[str, Any] = jwt.decode(
                token,
                key.key,
                algorithms=ALGORITHMS,
                audience=self._audience,
                issuer=self._issuer,
                options={"require": ["exp", "sub", "iss", "aud"]},
            )
        except jwt.InvalidTokenError as e:
            raise unauthorized() from e
        return claims


@dataclass(frozen=True)
class Caller:
    user_id: uuid.UUID
    email: str | None
    # From the access token hook. None when the user has no active membership.
    org_id: uuid.UUID | None
    org_role: str | None
    claims: dict[str, Any]


def _uuid(value: Any) -> uuid.UUID | None:
    if not isinstance(value, str):
        return None
    try:
        return uuid.UUID(value)
    except ValueError:
        return None


def caller_from_claims(claims: dict[str, Any]) -> Caller:
    """Accepts only the exact shape of a Supabase user token; anything else is a 401."""
    user_id = _uuid(claims.get("sub"))
    if user_id is None or claims.get("role") != "authenticated":
        raise unauthorized()
    org_id = None
    org_role = None
    if "org_id" in claims:
        org_id = _uuid(claims["org_id"])
        org_role = claims.get("org_role")
        if org_id is None or org_role not in ("admin", "agent"):
            raise unauthorized()
    email = claims.get("email")
    return Caller(
        user_id=user_id,
        email=email if isinstance(email, str) else None,
        org_id=org_id,
        org_role=org_role,
        claims=claims,
    )


def bearer_token(request: Request) -> str:
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise unauthorized()
    return token.strip()


def get_caller(request: Request) -> Caller:
    """FastAPI dependency: who is calling. Membership is checked again in the database (db.member_tx)."""
    verifier: TokenVerifier = request.app.state.verifier
    return caller_from_claims(verifier.verify(bearer_token(request)))
