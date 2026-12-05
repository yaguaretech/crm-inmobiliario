"""CORS lets in only the exact organization hosts: yaguaretech.net also hosts other sites (the landing,
other projects, email tracking), and none of them may call the API from a browser."""

import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from crm_api.db import Database
from crm_api.main import create_app
from crm_api.settings import Settings

TEMPLATE = Path(__file__).resolve().parents[1] / "template.yaml"


def _template_cors_regex() -> str:
    """The production value: CorsOriginRegex's default in template.yaml (YAML double-quoted string)."""
    text = TEMPLATE.read_text()
    block = text[text.index("CorsOriginRegex:") :]
    quoted = re.search(r'Default:\s*"((?:[^"\\]|\\.)*)"', block)
    assert quoted is not None
    return quoted.group(1).replace("\\\\", "\\")


def _preflight(client: TestClient, origin: str) -> int:
    r = client.options(
        "/api/v1/me",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )
    return r.status_code if r.headers.get("access-control-allow-origin") == origin else 400


@pytest.fixture(scope="module")
def production_client(settings: Settings, schema: str) -> TestClient:
    prod = settings.model_copy(update={"cors_origin_regex": _template_cors_regex()})
    return TestClient(create_app(settings=prod, db=Database(schema)))


def test_the_organization_host_is_allowed(production_client: TestClient) -> None:
    assert _preflight(production_client, "https://solari.yaguaretech.net") == 200


@pytest.mark.parametrize(
    "origin",
    [
        "https://www.yaguaretech.net",  # the landing
        "https://kitchen.yaguaretech.net",  # another project
        "https://send.yaguaretech.net",  # email tracking
        "https://yaguaretech.net",
        "http://solari.yaguaretech.net",  # not https
        "https://solari.yaguaretech.net.evil.example",
        "https://evilsolari.yaguaretech.net",
        "http://localhost:3000",  # local development stays off in AWS
    ],
)
def test_other_hosts_are_not_allowed(production_client: TestClient, origin: str) -> None:
    assert _preflight(production_client, origin) == 400


def test_without_configuration_only_local_development_is_allowed(settings: Settings, schema: str) -> None:
    default = Settings(supabase_url=settings.supabase_url, database_url=settings.database_url)
    client = TestClient(create_app(settings=default, db=Database(schema)))
    assert _preflight(client, "http://localhost:3000") == 200
    assert _preflight(client, "https://solari.yaguaretech.net") == 400
