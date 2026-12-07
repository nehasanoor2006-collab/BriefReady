"""SQLite database initialization and helper queries."""

from contextlib import contextmanager
import json
import sqlite3
from typing import Iterator
from app.config import get_settings


def get_connection() -> sqlite3.Connection:
    settings = get_settings()
    conn = sqlite3.connect(settings.db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with db_session() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                company TEXT NOT NULL DEFAULT '',
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS briefs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                client_name TEXT NOT NULL,
                original_request TEXT NOT NULL,
                status TEXT NOT NULL,
                analysis_mode TEXT NOT NULL,
                mode_label TEXT NOT NULL,
                provider_name TEXT NOT NULL,
                analysis_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            );
            """
        )


def row_to_brief_dict(row: sqlite3.Row) -> dict:
    payload = json.loads(row["analysis_json"])
    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "title": row["title"],
        "client_name": row["client_name"],
        "original_request": row["original_request"],
        "status": row["status"],
        "analysis_mode": row["analysis_mode"],
        "mode_label": row["mode_label"],
        "provider_name": row["provider_name"],
        "confirmed_requirements": payload.get("confirmed_requirements", []),
        "unclear_requirements": payload.get("unclear_requirements", []),
        "missing_information": payload.get("missing_information", []),
        "evidence_quotes": payload.get("evidence_quotes", []),
        "clarification_questions": payload.get("clarification_questions", []),
        "deliverables_checklist": payload.get("deliverables_checklist", []),
        "project_brief": payload.get("project_brief", {}),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }
