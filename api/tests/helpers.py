"""Users of the seed and request helpers shared by the tests (the fixtures are in conftest.py)."""

import uuid
from collections.abc import Callable

ADMIN_A = uuid.UUID("00000000-0000-0000-0000-0000000000a1")
AGENT_A = uuid.UUID("00000000-0000-0000-0000-0000000000a2")
LEFT_A = uuid.UUID("00000000-0000-0000-0000-0000000000a3")  # turned off by the tests that need it
ADMIN_B = uuid.UUID("00000000-0000-0000-0000-0000000000b1")
NOBODY = uuid.UUID("00000000-0000-0000-0000-0000000000c1")  # Auth user without membership

KID = "test-key"

# mint(user, *, overrides=None, drop=(), key=None, algorithm="ES256") -> signed token
Mint = Callable[..., str]


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}
