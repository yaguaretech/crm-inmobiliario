"""Clients: list and search, the phone unique per organization, the record with its leads, editing."""

from typing import Any

from fastapi.testclient import TestClient

from .contract import assert_problem, assert_schema
from .helpers import ADMIN_A, ADMIN_B, AGENT_A, Mint, auth


def _list(client: TestClient, token: str, **params: str) -> list[dict[str, Any]]:
    r = client.get("/api/v1/clients", params=params, headers=auth(token))
    assert r.status_code == 200, r.text
    rows: list[dict[str, Any]] = r.json()
    for row in rows:
        assert_schema(row, "ClientSummary")
    return rows


class TestList:
    def test_each_organization_sees_only_its_clients(self, client: TestClient, mint: Mint, crm: dict[str, str]) -> None:
        a = {c["id"] for c in _list(client, mint(AGENT_A))}
        b = {c["id"] for c in _list(client, mint(ADMIN_B))}
        assert {crm["marcos"], crm["lucia"], crm["no_leads"]} <= a
        assert crm["marcos_b"] in b
        assert not a & b

    def test_the_summary_counts_leads_and_the_last_activity(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        rows = {c["id"]: c for c in _list(client, mint(ADMIN_A))}
        marcos, none = rows[crm["marcos"]], rows[crm["no_leads"]]
        assert (marcos["lead_count"], marcos["open_lead_count"]) == (2, 1)  # the won lead is not open
        assert marcos["last_activity_at"] is not None
        assert (none["lead_count"], none["open_lead_count"], none["last_activity_at"]) == (0, 0, None)
        order = [c["id"] for c in _list(client, mint(ADMIN_A))]
        assert order.index(crm["marcos"]) < order.index(crm["no_leads"])  # no activity goes last

    def test_search_by_name_email_or_part_of_the_phone(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        token = mint(ADMIN_A)
        assert [c["id"] for c in _list(client, token, q="benítez")] == [crm["marcos"]]
        assert [c["id"] for c in _list(client, token, q="PAZ.TEST")] == [crm["lucia"]]
        assert [c["id"] for c in _list(client, token, q="555-101")] == [crm["marcos"]]

    def test_wildcards_in_the_search_are_taken_literally(self, client: TestClient, mint: Mint) -> None:
        assert _list(client, mint(ADMIN_A), q="%") == []
        assert _list(client, mint(ADMIN_A), q="_") == []

    def test_exact_phone_lookup_finds_the_duplicate_in_the_organization_only(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        assert [c["id"] for c in _list(client, mint(AGENT_A), phone="(0595) 981-555-101".replace("0595", "595"))] == [
            crm["marcos"]
        ]
        assert [c["id"] for c in _list(client, mint(ADMIN_B), phone="+595 981 555 101")] == [crm["marcos_b"]]
        assert _list(client, mint(AGENT_A), phone="sin dígitos") == []


class TestCreate:
    def test_creates_the_client(self, client: TestClient, mint: Mint) -> None:
        body = {"name": "  Ana Ríos ", "phone": "+595 985 700 001", "email": " ", "notes": "Llamó por el lago"}
        r = client.post("/api/v1/clients", json=body, headers=auth(mint(AGENT_A)))
        assert r.status_code == 201, r.text
        assert_schema(r.json(), "Client")
        assert (r.json()["name"], r.json()["email"], r.json()["notes"]) == ("Ana Ríos", None, "Llamó por el lago")

    def test_a_phone_already_in_the_organization_is_409_with_the_existing_client(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        r = client.post("/api/v1/clients", json={"name": "Otro", "phone": "595981555101"}, headers=auth(mint(AGENT_A)))
        body = assert_problem(r, 409, "duplicate_phone")
        assert body["detail"] == crm["marcos"]
        assert "Marcos Benítez" in body["title"]

    def test_the_same_phone_is_fine_in_another_organization(self, client: TestClient, mint: Mint) -> None:
        r = client.post(
            "/api/v1/clients", json={"name": "Lucía en Beta", "phone": "+595 982 000 222"}, headers=auth(mint(ADMIN_B))
        )
        assert r.status_code == 201, r.text

    def test_blank_name_or_short_phone_is_422_with_a_message_for_the_user(self, client: TestClient, mint: Mint) -> None:
        token = mint(AGENT_A)
        blank = assert_problem(
            client.post("/api/v1/clients", json={"name": " \n\t", "phone": "0981 700 002"}, headers=auth(token)),
            422,
            "invalid",
        )
        assert blank["title"] == "Completá el nombre"
        short = assert_problem(
            client.post("/api/v1/clients", json={"name": "Ana", "phone": "12-34"}, headers=auth(token)), 422, "invalid"
        )
        assert short["title"].startswith("Cargá un teléfono")
        missing = assert_problem(
            client.post("/api/v1/clients", json={"name": "Ana"}, headers=auth(token)), 422, "invalid"
        )
        assert missing["title"] == "Revisá los datos enviados"


class TestGet:
    def test_the_record_brings_all_its_leads_newest_first(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        r = client.get(f"/api/v1/clients/{crm['marcos']}", headers=auth(mint(AGENT_A)))
        assert r.status_code == 200, r.text
        assert_schema(r.json(), "ClientDetail")
        assert [lead["id"] for lead in r.json()["leads"]] == [crm["lead_marcos_lot"], crm["lead_marcos_won"]]

    def test_another_organizations_client_or_a_malformed_id_is_404(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        assert_problem(client.get(f"/api/v1/clients/{crm['marcos_b']}", headers=auth(mint(ADMIN_A))), 404, "not_found")
        assert_problem(client.get("/api/v1/clients/cli-04", headers=auth(mint(ADMIN_A))), 404, "not_found")


class TestUpdate:
    def test_edits_only_the_fields_sent(self, client: TestClient, mint: Mint, crm: dict[str, str]) -> None:
        token = mint(AGENT_A)
        r = client.patch(f"/api/v1/clients/{crm['no_leads']}", json={"notes": "Prefiere WhatsApp"}, headers=auth(token))
        assert r.status_code == 200, r.text
        assert_schema(r.json(), "Client")
        assert (r.json()["name"], r.json()["notes"]) == ("Sin Consultas", "Prefiere WhatsApp")
        same = client.patch(f"/api/v1/clients/{crm['no_leads']}", json={}, headers=auth(token))
        assert same.status_code == 200 and same.json()["notes"] == "Prefiere WhatsApp"

    def test_another_clients_phone_is_409_and_a_blank_name_is_422(
        self, client: TestClient, mint: Mint, crm: dict[str, str]
    ) -> None:
        token = mint(AGENT_A)
        dup = client.patch(
            f"/api/v1/clients/{crm['no_leads']}", json={"phone": "(595) 982-000-222"}, headers=auth(token)
        )
        assert assert_problem(dup, 409, "duplicate_phone")["detail"] == crm["lucia"]
        assert_problem(
            client.patch(f"/api/v1/clients/{crm['no_leads']}", json={"name": ""}, headers=auth(token)), 422, "invalid"
        )
        assert_problem(
            client.patch(f"/api/v1/clients/{crm['no_leads']}", json={"name": None}, headers=auth(token)), 422, "invalid"
        )

    def test_another_organizations_client_is_404(self, client: TestClient, mint: Mint, crm: dict[str, str]) -> None:
        r = client.patch(f"/api/v1/clients/{crm['marcos_b']}", json={"notes": "x"}, headers=auth(mint(ADMIN_A)))
        assert_problem(r, 404, "not_found")
