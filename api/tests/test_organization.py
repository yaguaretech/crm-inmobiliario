"""GET /stages and GET /agents: the organization's pipeline and the people a lead can be assigned to."""

import psycopg
from fastapi.testclient import TestClient

from .contract import assert_problem, assert_schema
from .helpers import ADMIN_A, ADMIN_B, LEFT_A, NOBODY, Mint, auth


class TestStages:
    def test_the_seven_default_stages_in_order_and_only_of_the_organization(
        self, client: TestClient, mint: Mint
    ) -> None:
        a = client.get("/api/v1/stages", headers=auth(mint(ADMIN_A))).json()
        b = client.get("/api/v1/stages", headers=auth(mint(ADMIN_B))).json()
        for stage in a:
            assert_schema(stage, "Stage")
        assert [s["name"] for s in a] == [
            "Nuevo", "Contactado", "Visita agendada", "Visita hecha", "Oferta", "Cerrado", "Perdido",
        ]  # fmt: skip
        assert [s["position"] for s in a] == list(range(7))
        assert [s["kind"] for s in a][-2:] == ["won", "lost"]
        assert not {s["id"] for s in a} & {s["id"] for s in b}

    def test_without_an_agency_it_is_403(self, client: TestClient, mint: Mint) -> None:
        assert_problem(client.get("/api/v1/stages", headers=auth(mint(NOBODY))), 403, "no_membership")


class TestAgents:
    def test_the_active_members_of_the_organization(self, client: TestClient, mint: Mint) -> None:
        agents = client.get("/api/v1/agents", headers=auth(mint(ADMIN_A))).json()
        for agent in agents:
            assert_schema(agent, "Agent")
        assert {a["name"]: a["role"] for a in agents} == {
            "Admin Alfa": "admin",
            "Agente Alfa": "agent",
            "Ya No Está": "agent",
        }

    def test_someone_who_left_is_not_offered(self, client: TestClient, mint: Mint, schema: str) -> None:
        with psycopg.connect(schema, autocommit=True) as conn:
            conn.execute("update memberships set active = false where user_id = %s", (LEFT_A,))
            try:
                names = [a["name"] for a in client.get("/api/v1/agents", headers=auth(mint(ADMIN_A))).json()]
            finally:
                conn.execute("update memberships set active = true where user_id = %s", (LEFT_A,))
        assert "Ya No Está" not in names
