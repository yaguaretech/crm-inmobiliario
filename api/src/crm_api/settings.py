from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Read from the environment (Lambda) or `api/.env` (local). See api/.env.example."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Supabase project URL (local: http://127.0.0.1:54321). The JWT issuer and its public keys come from it.
    supabase_url: str
    # Postgres through the Supabase pooler in transaction mode (cloud: port 6543).
    database_url: str
    # Front origins allowed to call the API: every organization's subdomain and local dev.
    cors_origin_regex: str = r"^https://[a-z0-9-]+\.yaguaretech\.net$|^http://localhost:3000$"
    jwt_audience: str = "authenticated"
    # Only when the API reaches Supabase by another name than the one in the tokens' `iss`
    # (e.g. the Lambda emulator inside Docker). Empty: <SUPABASE_URL>/auth/v1.
    jwt_issuer: str = ""
    # Interactive docs and the generated OpenAPI under /api/v1. Off in AWS; on for local development.
    expose_docs: bool = False

    @property
    def auth_url(self) -> str:
        # The URL may come with or without a trailing slash.
        return self.supabase_url.rstrip("/") + "/auth/v1"

    @property
    def issuer(self) -> str:
        return self.jwt_issuer.rstrip("/") or self.auth_url

    @property
    def jwks_url(self) -> str:
        return self.auth_url + "/.well-known/jwks.json"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # required fields come from the environment
