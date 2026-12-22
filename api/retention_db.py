"""Lightweight SQLite persistence for Retention Intelligence action tracking."""

from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DB_PATH = PROJECT_ROOT / "data" / "retention_actions.db"


def _get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_retention_db() -> None:
    """Create the retention_actions table if it does not exist."""
    with _get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS retention_actions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                customer_id TEXT NOT NULL,
                segment TEXT NOT NULL,
                recommended_action TEXT NOT NULL,
                owner TEXT NOT NULL DEFAULT 'Retention Team',
                status TEXT NOT NULL DEFAULT 'Pending',
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


def list_retention_actions() -> list[dict[str, Any]]:
    """Return all saved retention actions ordered by most recently updated."""
    init_retention_db()
    with _get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM retention_actions ORDER BY updated_at DESC, id DESC"
        ).fetchall()
    return [dict(r) for r in rows]


def create_retention_action(
    customer_id: str,
    segment: str,
    recommended_action: str,
    owner: str = "Retention Team",
    notes: str = "",
) -> dict[str, Any]:
    """Insert a new retention action item."""
    init_retention_db()
    now = datetime.now(timezone.utc).isoformat()
    with _get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO retention_actions
            (customer_id, segment, recommended_action, owner, status, notes, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'Pending', ?, ?, ?)
            """,
            (customer_id, segment, recommended_action, owner, notes, now, now),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM retention_actions WHERE id = ?", (cur.lastrowid,)
        ).fetchone()
    return dict(row)


def update_retention_action_status(action_id: int, status: str) -> dict[str, Any] | None:
    """Update status ('Pending', 'In Progress', 'Completed') of an action item."""
    init_retention_db()
    now = datetime.now(timezone.utc).isoformat()
    with _get_connection() as conn:
        conn.execute(
            "UPDATE retention_actions SET status = ?, updated_at = ? WHERE id = ?",
            (status, now, action_id),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM retention_actions WHERE id = ?", (action_id,)
        ).fetchone()
    return dict(row) if row else None
