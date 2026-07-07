"""
core/local_db.py — Local Postgres adapter that mimics the Supabase client
query-builder interface so all repositories work without any changes.

Supports:
  .table(name)
  .select(cols)
  .insert(payload)
  .update(payload)
  .upsert(payload, on_conflict=...)
  .eq(col, val)
  .in_(col, vals)
  .limit(n)
  .order(col, desc=False)
  .execute() -> SimpleNamespace(data=[...])
"""

from __future__ import annotations

import re
from types import SimpleNamespace
from typing import Any, Optional

import psycopg2
import psycopg2.extras


# ─────────────────────────────────────────────────────────────────────────────
# Result wrapper
# ─────────────────────────────────────────────────────────────────────────────

class _Result:
    def __init__(self, data: list[dict]):
        self.data = data


# ─────────────────────────────────────────────────────────────────────────────
# Fluent query builder
# ─────────────────────────────────────────────────────────────────────────────

class _QueryBuilder:
    """
    A minimal fluent query builder backed by a psycopg2 connection.
    Mirrors the subset of the Supabase PostgREST client used by the repos.
    """

    def __init__(self, conn, table: str):
        self._conn = conn
        self._table = table

        # operation: "select" | "insert" | "update" | "upsert" | "delete"
        self._op: str = "select"
        self._cols: str = "*"
        self._payload: Optional[dict | list] = None
        self._on_conflict: Optional[str] = None

        # WHERE clauses: list of (col, val)
        self._eq_filters: list[tuple[str, Any]] = []
        self._in_filter: Optional[tuple[str, list]] = None

        self._limit: Optional[int] = None
        self._order_col: Optional[str] = None
        self._order_desc: bool = False

    # ── operation builders ────────────────────────────────────────────────────

    def select(self, cols: str = "*") -> "_QueryBuilder":
        self._op = "select"
        # Strip out Supabase join syntax like "source:source_account_id(google_email)"
        # and convert them to plain column names for now (local DB doesn't need joins
        # via this builder; add explicit JOINs if needed later).
        self._cols = self._simplify_select(cols)
        return self

    def insert(self, payload: dict | list) -> "_QueryBuilder":
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload: dict) -> "_QueryBuilder":
        self._op = "update"
        self._payload = payload
        return self

    def upsert(self, payload: dict | list, on_conflict: Optional[str] = None) -> "_QueryBuilder":
        self._op = "upsert"
        self._payload = payload
        self._on_conflict = on_conflict
        return self

    def delete(self) -> "_QueryBuilder":
        self._op = "delete"
        return self

    # ── filters & options ─────────────────────────────────────────────────────

    def eq(self, col: str, val: Any) -> "_QueryBuilder":
        self._eq_filters.append((col, val))
        return self

    def in_(self, col: str, vals: list) -> "_QueryBuilder":
        self._in_filter = (col, vals)
        return self

    def limit(self, n: int) -> "_QueryBuilder":
        self._limit = n
        return self

    def order(self, col: str, desc: bool = False) -> "_QueryBuilder":
        self._order_col = col
        self._order_desc = desc
        return self

    # ── execute ───────────────────────────────────────────────────────────────

    def execute(self) -> _Result:
        with self._conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            if self._op == "select":
                rows = self._exec_select(cur)
            elif self._op == "insert":
                rows = self._exec_insert(cur)
            elif self._op == "update":
                rows = self._exec_update(cur)
            elif self._op == "upsert":
                rows = self._exec_upsert(cur)
            elif self._op == "delete":
                rows = self._exec_delete(cur)
            else:
                rows = []
            self._conn.commit()
        return _Result([dict(r) for r in rows])

    # ── private helpers ───────────────────────────────────────────────────────

    def _simplify_select(self, cols: str) -> str:
        """
        Remove Supabase-style join aliases like:
          "*, source:source_account_id(google_email), destination:destination_account_id(google_email)"
        For the local adapter we just select * (or plain column names) and skip joins.
        """
        parts = [p.strip() for p in cols.split(",")]
        clean = []
        for p in parts:
            # drop anything that looks like "alias:col(sub_col)"
            if re.search(r'\w+:\w+\(', p):
                continue
            clean.append(p)
        return ", ".join(clean) if clean else "*"

    def _where_clause(self, params: list) -> str:
        clauses = []
        for col, val in self._eq_filters:
            clauses.append(f"{col} = %s")
            params.append(val)
        if self._in_filter:
            col, vals = self._in_filter
            placeholders = ", ".join(["%s"] * len(vals))
            clauses.append(f"{col} IN ({placeholders})")
            params.extend(vals)
        if not clauses:
            return ""
        return "WHERE " + " AND ".join(clauses)

    def _exec_select(self, cur) -> list:
        params: list = []
        where = self._where_clause(params)
        sql = f"SELECT {self._cols} FROM {self._table} {where}"
        if self._order_col:
            direction = "DESC" if self._order_desc else "ASC"
            sql += f" ORDER BY {self._order_col} {direction}"
        if self._limit:
            sql += f" LIMIT {self._limit}"
        cur.execute(sql, params)
        return cur.fetchall()

    def _exec_insert(self, cur) -> list:
        rows = self._payload if isinstance(self._payload, list) else [self._payload]
        result = []
        for row in rows:
            cols = ", ".join(row.keys())
            placeholders = ", ".join(["%s"] * len(row))
            sql = f"INSERT INTO {self._table} ({cols}) VALUES ({placeholders}) RETURNING *"
            cur.execute(sql, list(row.values()))
            result.extend(cur.fetchall())
        return result

    def _exec_update(self, cur) -> list:
        params: list = list(self._payload.values())
        set_clause = ", ".join(f"{k} = %s" for k in self._payload.keys())
        where_params: list = []
        where = self._where_clause(where_params)
        params.extend(where_params)
        sql = f"UPDATE {self._table} SET {set_clause} {where} RETURNING *"
        cur.execute(sql, params)
        return cur.fetchall()

    def _exec_upsert(self, cur) -> list:
        rows = self._payload if isinstance(self._payload, list) else [self._payload]
        result = []
        for row in rows:
            cols = ", ".join(row.keys())
            placeholders = ", ".join(["%s"] * len(row))
            if self._on_conflict:
                # determine update columns (all except the conflict column)
                conflict_col = self._on_conflict
                update_cols = [k for k in row.keys() if k != conflict_col]
                if update_cols:
                    update_clause = ", ".join(f"{k} = EXCLUDED.{k}" for k in update_cols)
                    conflict_sql = f"ON CONFLICT ({conflict_col}) DO UPDATE SET {update_clause}"
                else:
                    conflict_sql = f"ON CONFLICT ({conflict_col}) DO NOTHING"
            else:
                # No explicit conflict column — derive from table primary keys
                # Fallback: try using all cols in a DO NOTHING
                conflict_sql = "ON CONFLICT DO NOTHING"
            sql = (
                f"INSERT INTO {self._table} ({cols}) VALUES ({placeholders}) "
                f"{conflict_sql} RETURNING *"
            )
            cur.execute(sql, list(row.values()))
            fetched = cur.fetchall()
            # If DO NOTHING fired (no RETURNING row), re-select the existing row
            if not fetched and self._on_conflict:
                conflict_val = row[self._on_conflict]
                cur.execute(
                    f"SELECT * FROM {self._table} WHERE {self._on_conflict} = %s",
                    [conflict_val],
                )
                fetched = cur.fetchall()
            result.extend(fetched)
        return result

    def _exec_delete(self, cur) -> list:
        params: list = []
        where = self._where_clause(params)
        sql = f"DELETE FROM {self._table} {where} RETURNING *"
        cur.execute(sql, params)
        return cur.fetchall()


# ─────────────────────────────────────────────────────────────────────────────
# Top-level local client (mimics supabase.Client surface)
# ─────────────────────────────────────────────────────────────────────────────

class LocalDBClient:
    """
    Drop-in replacement for the Supabase client used exclusively in local dev.
    Uses a persistent psycopg2 connection with autocommit=False.
    """

    def __init__(self, database_url: str):
        self._conn = psycopg2.connect(database_url)
        self._conn.autocommit = False

    def table(self, name: str) -> _QueryBuilder:
        return _QueryBuilder(self._conn, name)

    def close(self):
        self._conn.close()
