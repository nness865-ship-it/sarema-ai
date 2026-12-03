"""User account storage — repository functions over the `users` table."""

import time
from dataclasses import dataclass
from typing import Optional

from app.database.db import get_connection


@dataclass
class User:
    id: int
    username: str
    display_name: str
    password_hash: str
    created_at: float


def _row_to_user(row) -> User:
    return User(
        id=row["id"],
        username=row["username"],
        display_name=row["display_name"],
        password_hash=row["password_hash"],
        created_at=row["created_at"],
    )


def create_user(username: str, display_name: str, password_hash: str) -> User:
    conn = get_connection()
    cur = conn.execute(
        "INSERT INTO users (username, display_name, password_hash, created_at) VALUES (?, ?, ?, ?)",
        (username, display_name, password_hash, time.time()),
    )
    conn.commit()
    return User(id=cur.lastrowid, username=username, display_name=display_name, password_hash=password_hash, created_at=time.time())


def get_user_by_username(username: str) -> Optional[User]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    return _row_to_user(row) if row else None


def get_user_by_id(user_id: int) -> Optional[User]:
    conn = get_connection()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return _row_to_user(row) if row else None


def delete_user(user_id: int) -> None:
    conn = get_connection()
    conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
    conn.commit()
