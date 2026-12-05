"""Configuration read from the environment: a wrong value fails at startup, naming the variable but never
showing its value (the database URL carries the password)."""

from collections.abc import Callable, Iterator
from pathlib import Path

import pytest

from crm_api.settings import ConfigurationError, Settings, get_settings

GOOD = {
    "SUPABASE_URL": "https://abcdefghijklmnopqrst.supabase.co",
    "DATABASE_URL": "postgresql://u:secret-pw@h:6543/postgres",
}


SetEnv = Callable[..., None]


@pytest.fixture
def env(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[SetEnv]:
    monkeypatch.chdir(tmp_path)  # no api/.env in the way
    get_settings.cache_clear()

    def _set(**values: str) -> None:
        for k, v in values.items():
            monkeypatch.setenv(k, v)

    yield _set
    get_settings.cache_clear()


def test_valid_settings_are_read_and_trimmed(env: SetEnv) -> None:
    env(SUPABASE_URL=GOOD["SUPABASE_URL"] + "\n", DATABASE_URL=" " + GOOD["DATABASE_URL"] + "\n")
    s = get_settings()
    assert s.database_url == GOOD["DATABASE_URL"]
    assert s.auth_url == GOOD["SUPABASE_URL"] + "/auth/v1"


@pytest.mark.parametrize(
    ("variable", "value"),
    [
        ("DATABASE_URL", "/tmp/pasted-image-4.png"),  # what a pasted screenshot leaves behind
        ("DATABASE_URL", "db.ref.supabase.co:5432"),
        ("DATABASE_URL", "mysql://u:secret-pw@h/db"),
        ("DATABASE_URL", ""),
        # The placeholder's brackets left around the password: urlsplit's own error would quote the URL.
        ("DATABASE_URL", "postgresql://postgres.ref:[secret-pw]@aws-0-sa-east-1.pooler.supabase.com:6543/postgres"),
        ("DATABASE_URL", "postgresql://u:secret-pw@h:not-a-port/db"),
        # Cut while pasting, no @host: the password is read as the port, and its error quotes it.
        ("DATABASE_URL", "postgresql://postgres.ref:secret-pw"),
        ("SUPABASE_URL", "abcdefghijklmnopqrst.supabase.co"),
        ("SUPABASE_URL", "ftp://x"),
    ],
)
def test_a_malformed_value_fails_naming_the_variable_without_its_value(env: SetEnv, variable: str, value: str) -> None:
    env(**{**GOOD, variable: value})
    with pytest.raises(ConfigurationError) as e:
        get_settings()
    message = str(e.value)
    assert variable in message
    if value:
        assert value not in message
    assert "secret-pw" not in message
    assert e.value.__cause__ is None and e.value.__suppress_context__


def test_a_missing_variable_fails_naming_it(env: SetEnv, monkeypatch: pytest.MonkeyPatch) -> None:
    env(SUPABASE_URL=GOOD["SUPABASE_URL"])
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(ConfigurationError, match="DATABASE_URL"):
        get_settings()


def test_a_host_given_as_a_parameter_is_a_valid_url() -> None:
    s = Settings(supabase_url=GOOD["SUPABASE_URL"], database_url="postgresql://postgres@/postgres?host=/tmp/pg")
    assert s.database_url.endswith("?host=/tmp/pg")


def test_settings_built_in_code_are_validated_too() -> None:
    with pytest.raises(ValueError, match="Postgres URL"):
        Settings(supabase_url=GOOD["SUPABASE_URL"], database_url="/tmp/pasted-image-4.png")
