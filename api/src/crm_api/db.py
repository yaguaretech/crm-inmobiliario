"""One transaction per request, as the caller, so RLS and the triggers apply the rules.

The API connects as the project's database user but switches to the `authenticated` role (or
`anon` for public routes) and loads the verified JWT claims, the way Supabase's own Data API
does. The service role is only for onboarding scripts, never for a user request.

Routes use the transaction as a `with` block: the commit happens when the block ends, inside
the route, so a failure at commit time reaches the client instead of a 2xx with nothing stored.
"""

import json
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from psycopg import Connection
from psycopg.rows import DictRow, dict_row
from psycopg_pool import ConnectionPool

from .auth import Caller
from .errors import no_membership

Conn = Connection[DictRow]

# Time budget of a request, below the Lambda timeout (template.yaml, 15 s):
# 5 s fetching the JWKS (auth.py) + 3 s waiting for a connection + 4 s per statement.
POOL_WAIT_S = 3
# Set per transaction: Supabase's own limits on `authenticated`/`anon` (8 s / 3 s) apply only
# when those roles log in, not after SET ROLE, so without these a query would have no limit.
STATEMENT_TIMEOUT = "4s"
LOCK_TIMEOUT = "3s"


class Database:
    def __init__(self, url: str, max_size: int = 4):
        self._url = url
        self._max_size = max_size
        self._pool: ConnectionPool[Conn] | None = None

    def pool(self) -> ConnectionPool[Conn]:
        # Opened on first use: a Lambda that never touches the database never connects.
        if self._pool is None:
            kwargs: dict[str, Any] = {
                "row_factory": dict_row,
                # The Supabase pooler in transaction mode does not keep prepared statements.
                "prepare_threshold": None,
            }
            self._pool = ConnectionPool(
                self._url,
                min_size=0,
                max_size=self._max_size,
                kwargs=kwargs,
                check=ConnectionPool.check_connection,
                timeout=POOL_WAIT_S,
                open=True,
            )
        return self._pool

    def close(self) -> None:
        if self._pool is not None:
            self._pool.close()
            self._pool = None

    @contextmanager
    def member_tx(self, caller: Caller) -> Iterator[Conn]:
        """A transaction as a member of the caller's organization. 403 no_membership when the
        token's organization is not an active membership any more (left after the token was issued)."""
        if caller.org_id is None:  # the hook leaves org_id out when there is no active membership
            raise no_membership()
        with self.pool().connection() as conn, conn.transaction():
            conn.execute("set local role authenticated")
            _set_limits(conn)
            conn.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps(caller.claims),))
            row = conn.execute("select app.org_id() as org_id").fetchone()
            if row is None or row["org_id"] is None:
                raise no_membership()
            yield conn

    @contextmanager
    def anon_tx(self) -> Iterator[Conn]:
        """A transaction without a session (public routes such as the login brand)."""
        with self.pool().connection() as conn, conn.transaction():
            conn.execute("set local role anon")
            _set_limits(conn)
            yield conn


def _set_limits(conn: Conn) -> None:
    conn.execute(
        "select set_config('statement_timeout', %s, true), set_config('lock_timeout', %s, true)",
        (STATEMENT_TIMEOUT, LOCK_TIMEOUT),
    )
