"""GET /me and the session rules: same cases as describe("sesión") in web/src/mocks/api.test.ts."""

import time

import psycopg
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from crm_api.db import Database
from crm_api.main import create_app
from crm_api.settings import Settings

from .contract import assert_problem, assert_schema
from .helpers import ADMIN_A, ADMIN_B, AGENT_A, LEFT_A, NOBODY, Mint, auth


class TestMe:
    def test_brings_the_organization_brand_and_active_modules_of_the_token(
        self, client: TestClient, mint: Mint
    ) -> None:
        r = client.get("/api/v1/me", headers=auth(mint(ADMIN_A)))
        assert r.status_code == 200, r.text
        me = r.json()
        assert_schema(me, "Me")
        assert me["user"] == {"id": str(ADMIN_A), "name": "Admin Alfa", "email": "admin@a.test", "role": "admin"}
        assert me["organization"]["slug"] == "alfa"
        assert [m["key"] for m in me["modules"]] == ["aguavista"]
        assert me["modules"][0]["config"]["image_width"] == 3000

        beta = client.get("/api/v1/me", headers=auth(mint(ADMIN_B))).json()
        assert beta["organization"]["slug"] == "beta"
        assert beta["modules"] == []

    def test_brand_keys_outside_the_contract_are_not_exposed(self, client: TestClient, mint: Mint) -> None:
        branding = client.get("/api/v1/me", headers=auth(mint(AGENT_A))).json()["organization"]["branding"]
        assert "internal_note" not in branding
        assert branding["nav_style"] == "dark"

    def test_the_role_comes_from_the_membership_not_from_the_token(self, client: TestClient, mint: Mint) -> None:
        # A token issued while they were admin, after the admin made them an agent.
        token = mint(AGENT_A, overrides={"org_role": "admin"})
        assert client.get("/api/v1/me", headers=auth(token)).json()["user"]["role"] == "agent"


class TestUnauthorized:
    def test_no_token_or_a_broken_one_is_401(self, client: TestClient, mint: Mint) -> None:
        for headers in (
            {},
            {"Authorization": "Basic abc"},
            {"Authorization": "Bearer "},
            auth("no-es-un-jwt"),
            auth("a.b.c"),
        ):
            r = client.get("/api/v1/me", headers=headers)
            assert_problem(r, 401, "unauthorized")
            assert r.headers["www-authenticate"] == "Bearer"

    def test_expired_wrong_audience_issuer_or_key_is_401(self, client: TestClient, mint: Mint) -> None:
        other_key = ec.generate_private_key(ec.SECP256R1())
        for token in (
            mint(ADMIN_A, overrides={"exp": int(time.time()) - 10}),
            mint(ADMIN_A, overrides={"aud": "otra-app"}),
            mint(ADMIN_A, overrides={"iss": "https://otro.supabase.co/auth/v1"}),
            mint(ADMIN_A, key=other_key),
            mint(ADMIN_A, drop=("exp",)),
        ):
            assert_problem(client.get("/api/v1/me", headers=auth(token)), 401, "unauthorized")

    def test_legacy_hs256_keys_and_non_user_tokens_are_401(self, client: TestClient, mint: Mint) -> None:
        # The legacy anon/service keys are HS256 JWTs: never a user, even if the claims look right.
        hs256 = mint(ADMIN_A, key="a-shared-secret-long-enough-for-hs256-0123456789", algorithm="HS256")
        for token in (
            hs256,
            mint(ADMIN_A, overrides={"role": "anon"}),
            mint(ADMIN_A, overrides={"role": "service_role"}),
            mint(ADMIN_A, overrides={"sub": "no-es-un-uuid"}),
            mint(ADMIN_A, overrides={"org_id": "no-es-un-uuid"}),
            mint(ADMIN_A, overrides={"org_role": "superadmin"}),
        ):
            assert_problem(client.get("/api/v1/me", headers=auth(token)), 401, "unauthorized")


class TestNoMembership:
    def test_a_valid_token_without_an_agency_is_403_not_401(self, client: TestClient, mint: Mint) -> None:
        # The hook leaves org_id out for a user without an active membership.
        assert_problem(client.get("/api/v1/me", headers=auth(mint(NOBODY))), 403, "no_membership")

    def test_a_member_who_left_after_the_token_was_issued_sees_nothing(
        self, client: TestClient, mint: Mint, schema: str
    ) -> None:
        token = mint(LEFT_A)  # issued while active: carries org_id
        with psycopg.connect(schema, autocommit=True) as conn:
            conn.execute("update memberships set active = false where user_id = %s", (LEFT_A,))
            try:
                assert_problem(client.get("/api/v1/me", headers=auth(token)), 403, "no_membership")
            finally:
                conn.execute("update memberships set active = true where user_id = %s", (LEFT_A,))
        assert client.get("/api/v1/me", headers=auth(token)).status_code == 200

    def test_a_signed_org_id_of_another_agency_gives_nothing(self, client: TestClient, mint: Mint) -> None:
        other_org = client.get("/api/v1/me", headers=auth(mint(ADMIN_B))).json()["organization"]["id"]
        assert_problem(
            client.get("/api/v1/me", headers=auth(mint(AGENT_A, overrides={"org_id": other_org}))), 403, "no_membership"
        )


class TestIssuer:
    def test_by_default_the_issuer_is_the_project_auth_url_with_or_without_slash(self, settings: Settings) -> None:
        assert settings.issuer == settings.auth_url
        assert Settings(
            supabase_url="http://kong:8000/",
            database_url="postgresql://u@h/db",
            jwt_issuer="http://127.0.0.1:54321/auth/v1/",
        ).issuer == ("http://127.0.0.1:54321/auth/v1")

    def test_a_configured_issuer_accepts_its_tokens_and_rejects_the_default_one(
        self, settings: Settings, mint: Mint, schema: str
    ) -> None:
        other = settings.model_copy(update={"jwt_issuer": "http://127.0.0.1:54321/auth/v1"})
        with TestClient(create_app(settings=other, db=Database(schema))) as c:
            ok = mint(ADMIN_A, overrides={"iss": "http://127.0.0.1:54321/auth/v1"})
            assert c.get("/api/v1/me", headers=auth(ok)).status_code == 200
            assert_problem(c.get("/api/v1/me", headers=auth(mint(ADMIN_A))), 401, "unauthorized")
