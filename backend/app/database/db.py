"""SQLite connection + schema for account data. Kept to plain sqlite3 (no
ORM) to match the rest of the backend's lightweight storage style — this is
the first relational data the app has needed; everything before this was
either in-memory or a flat JSON file per record.
"""

import sqlite3
import threading

from app.utils.config import DB_PATH

_local = threading.local()


def get_connection() -> sqlite3.Connection:
    if not hasattr(_local, "conn"):
        conn = sqlite3.connect(DB_PATH, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        _local.conn = conn
    return _local.conn


def init_db() -> None:
    conn = get_connection()
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            display_name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            created_at REAL NOT NULL
        )
        """
    )
    conn.commit()
