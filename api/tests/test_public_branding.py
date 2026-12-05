"""GET /public/organizations/{slug}/branding: the login screen's brand, without a session."""

from fastapi.testclient import TestClient

from .contract import assert_problem, assert_schema


def test_the_brand_is_read_by_slug_without_a_session(client: TestClient) -> None:
    r = client.get("/api/v1/public/organizations/ALFA/branding")
    assert r.status_code == 200, r.text
    assert_schema(r.json(), "PublicBranding")
    assert r.json()["slug"] == "alfa"
    assert r.json()["branding"]["display_name"] == "Alfa"
    assert "internal_note" not in r.json()["branding"]


def test_an_unknown_slug_is_404(client: TestClient) -> None:
    assert_problem(client.get("/api/v1/public/organizations/nadie/branding"), 404, "not_found")
