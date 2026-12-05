"""Leads: the list and its filters, the record, and creating one (with its first note)."""

from typing import Any

import psycopg
from fastapi.testclient import TestClient

from .contract import assert_problem, assert_schema
from .helpers import ADMIN_A, ADMIN_B, AGENT_A, LEFT_A, Mint, auth


def _ids(client: TestClient, token: str, **params: str) -> list[str]:
    r = client.get("/api/v1/leads", params=params, headers=auth(token))
    assert r.status_code == 200, r.text
    rows: list[dict[str, Any]] = r.json()
    for row in rows:
        assert_schema(row, "Lead")
    return [row["id"] for row in rows]


def _stage_id(client: TestClient, token: str, position: int) -> str:
    stage_id: str = client.get("/api/v1/stages", headers=auth(token)).json()[position]["id"]
    return stage_id


class TestList:
    def test_each_organization_sees_only_its_leads(self, client: TestClient, mint: Mint, crm: dict[str, str]) -> None:
        a, b = set(_ids(client, mint(AGENT_A))), set(_ids(client, mint(ADMIN_B)))
        assert {crm["lead_marcos_lot"], crm["lead_lucia_dev"], crm["lead_marcos_won"]} <= a
        assert crm["lead_b"] in b and not a & b

    def test_filters_by_stage_agent_unassigned_and_channel(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        token = mint(ADMIN_A)
        contacted = _ids(client, token, stage_id=_stage_id(client, token, 1))
        assert crm["lead_marcos_lot"] in contacted and crm["lead_lucia_dev"] not in contacted
        unassigned = _ids(client, token, agent_id="none")
        assert crm["lead_lucia_dev"] in unassigned and crm["lead_marcos_lot"] not in unassigned
        assert crm["lead_marcos_lot"] in _ids(client, token, agent_id=str(AGENT_A))
        assert crm["lead_marcos_won"] not in _ids(client, token, agent_id=str(AGENT_A))
        assert crm["lead_marcos_lot"] in _ids(client, token, channel="whatsapp")
        assert crm["lead_lucia_dev"] not in _ids(client, token, channel="whatsapp")

    def test_a_development_includes_the_leads_on_its_units(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        token = mint(ADMIN_A)
        by_dev = _ids(client, token, development_id=crm["dev_a"])
        assert {crm["lead_marcos_lot"], crm["lead_lucia_dev"]} <= set(by_dev)
        assert crm["lead_marcos_won"] not in by_dev  # a resale outside the development
        assert _ids(client, token, unit_id=crm["unit_a_lot"]) == [crm["lead_marcos_lot"]]

    def test_search_by_client_name_or_phone(self, client: TestClient, mint: Mint, crm: dict[str, str]) -> None:
        token = mint(ADMIN_A)
        assert set(_ids(client, token, q="benítez")) >= {crm["lead_marcos_lot"], crm["lead_marcos_won"]}
        assert crm["lead_lucia_dev"] in _ids(client, token, q="982 000")

    def test_an_id_filter_that_is_not_an_id_matches_nothing(self, client: TestClient, mint: Mint) -> None:
        token = mint(ADMIN_A)
        for key in ("stage_id", "agent_id", "development_id", "unit_id"):
            assert _ids(client, token, **{key: "org-solari:st-new"}) == []
        assert_problem(client.get("/api/v1/leads", params={"channel": "fax"}, headers=auth(token)), 422, "invalid")


class TestGet:
    def test_the_lead_with_its_client_property_and_agent(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        lot = client.get(f"/api/v1/leads/{crm['lead_marcos_lot']}", headers=auth(mint(AGENT_A))).json()
        assert_schema(lot, "Lead")
        assert lot["client"]["name"] == "Marcos Benítez"
        assert lot["property"] == {"kind": "unit", "id": crm["unit_a_lot"], "label": "Lote 1"}
        assert lot["assigned_agent"] == {"id": str(AGENT_A), "name": "Agente Alfa", "role": "agent"}
        dev = client.get(f"/api/v1/leads/{crm['lead_lucia_dev']}", headers=auth(mint(AGENT_A))).json()
        assert dev["property"] == {"kind": "development", "id": crm["dev_a"], "label": "Barrio Río"}
        assert dev["assigned_agent"] is None

    def test_another_organizations_lead_or_a_malformed_id_is_404(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        assert_problem(client.get(f"/api/v1/leads/{crm['lead_b']}", headers=auth(mint(ADMIN_A))), 404, "not_found")
        assert_problem(client.get("/api/v1/leads/lead-1", headers=auth(mint(ADMIN_A))), 404, "not_found")


class TestCreate:
    def test_an_agents_lead_is_theirs_and_starts_in_the_first_stage(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        token = mint(AGENT_A)
        body = {
            "client_id": crm["lucia"],
            "channel": "instagram",
            "operation": "compra",
            "assigned_agent_id": str(ADMIN_A),
        }
        r = client.post("/api/v1/leads", json=body, headers=auth(token))
        assert r.status_code == 201, r.text
        assert_schema(r.json(), "Lead")
        assert r.json()["assigned_agent"]["id"] == str(AGENT_A)
        assert r.json()["stage_id"] == _stage_id(client, token, 0)
        assert (r.json()["created_via"], r.json()["last_interaction_at"]) == ("formulario", None)

    def test_the_first_note_is_its_first_interaction(
        self, client: TestClient, mint: Mint, crm: dict[str, str], schema: str
    ) -> None:
        body = {
            "client_id": crm["no_leads"],
            "channel": "web",
            "operation": "compra",
            "note": "  Vio el reel del lago  ",
        }
        r = client.post("/api/v1/leads", json=body, headers=auth(mint(AGENT_A)))
        assert r.status_code == 201, r.text
        assert r.json()["last_interaction_at"] is not None
        with psycopg.connect(schema) as conn:
            rows = conn.execute(
                "select t.key, i.body, i.author_id from interactions i join interaction_types t on t.id = i.type_id where i.lead_id = %s",
                (r.json()["id"],),
            ).fetchall()
        assert rows == [("nota", "Vio el reel del lago", AGENT_A)]

    def test_an_admin_assigns_and_picks_the_property(self, client: TestClient, mint: Mint, crm: dict[str, str]) -> None:
        body = {
            "client_id": crm["marcos"], "unit_id": crm["unit_a_resale"], "channel": "referido",
            "operation": "compra", "assigned_agent_id": str(AGENT_A), "created_via": "ia",
        }  # fmt: skip
        r = client.post("/api/v1/leads", json=body, headers=auth(mint(ADMIN_A)))
        assert r.status_code == 201, r.text
        assert (r.json()["assigned_agent"]["id"], r.json()["property"]["label"], r.json()["created_via"]) == (
            str(AGENT_A), "Casa reventa", "ia",
        )  # fmt: skip

    def test_another_organizations_client_or_property_is_404(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        token = mint(ADMIN_A)
        base = {"client_id": crm["marcos"], "channel": "web", "operation": "compra"}
        assert_problem(
            client.post("/api/v1/leads", json={**base, "client_id": crm["marcos_b"]}, headers=auth(token)),
            404,
            "not_found",
        )
        assert_problem(
            client.post("/api/v1/leads", json={**base, "unit_id": crm["unit_b"]}, headers=auth(token)), 404, "not_found"
        )
        assert_problem(
            client.post("/api/v1/leads", json={**base, "development_id": crm["dev_b"]}, headers=auth(token)),
            404,
            "not_found",
        )
        assert_problem(
            client.post("/api/v1/leads", json={**base, "unit_id": "unit-2451"}, headers=auth(token)), 404, "not_found"
        )

    def test_an_invalid_stage_or_agent_is_422(
        self, client: TestClient, mint: Mint, crm: dict[str, str], schema: str
    ) -> None:
        token = mint(ADMIN_A)
        base = {"client_id": crm["marcos"], "channel": "web", "operation": "compra"}
        other_stage = _stage_id(client, mint(ADMIN_B), 0)
        assert (
            assert_problem(
                client.post("/api/v1/leads", json={**base, "stage_id": other_stage}, headers=auth(token)),
                422,
                "invalid",
            )["title"]
            == "Etapa inválida"
        )
        assert_problem(
            client.post("/api/v1/leads", json={**base, "assigned_agent_id": str(ADMIN_B)}, headers=auth(token)),
            422,
            "invalid",
        )
        with psycopg.connect(schema, autocommit=True) as conn:
            conn.execute("update memberships set active = false where user_id = %s", (LEFT_A,))
            try:
                left = client.post(
                    "/api/v1/leads", json={**base, "assigned_agent_id": str(LEFT_A)}, headers=auth(token)
                )
            finally:
                conn.execute("update memberships set active = true where user_id = %s", (LEFT_A,))
        assert assert_problem(left, 422, "invalid")["title"].startswith("Asesor inválido")
