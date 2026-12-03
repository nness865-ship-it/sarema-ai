import sqlite3
import threading

import pytest

from app.database import db


@pytest.fixture(autouse=True)
def isolated_db(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")
    monkeypatch.setattr(db, "_local", threading.local())
    yield


class TestGetConnection:
    def test_returns_a_working_sqlite_connection(self):
        conn = db.get_connection()
        assert conn.execute("SELECT 1").fetchone()[0] == 1

    def test_returns_the_same_connection_object_on_repeated_calls_from_the_same_thread(self):
        first = db.get_connection()
        second = db.get_connection()
        assert first is second

    def test_uses_a_distinct_connection_per_thread(self):
        connections = {}

        def grab(name):
            connections[name] = db.get_connection()

        thread = threading.Thread(target=grab, args=("other",))
        thread.start()
        thread.join()

        main_conn = db.get_connection()
        assert connections["other"] is not main_conn

    def test_row_factory_allows_column_access_by_name(self):
        conn = db.get_connection()
        row = conn.execute("SELECT 1 AS one").fetchone()
        assert row["one"] == 1

    def test_foreign_keys_pragma_is_enabled(self):
        conn = db.get_connection()
        assert conn.execute("PRAGMA foreign_keys").fetchone()[0] == 1


class TestInitDb:
    def test_creates_the_users_table(self):
        db.init_db()
        conn = db.get_connection()
        tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        assert "users" in tables

    def test_is_idempotent(self):
        db.init_db()
        db.init_db()  # must not raise on a table that already exists
        conn = db.get_connection()
        tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        assert "users" in tables

    def test_the_users_table_enforces_a_unique_username(self):
        db.init_db()
        conn = db.get_connection()
        conn.execute(
            "INSERT INTO users (username, display_name, password_hash, created_at) VALUES (?, ?, ?, ?)",
            ("learner1", "Learner", "hash", 0.0),
        )
        conn.commit()
        with pytest.raises(sqlite3.IntegrityError):
            conn.execute(
                "INSERT INTO users (username, display_name, password_hash, created_at) VALUES (?, ?, ?, ?)",
                ("learner1", "Someone Else", "otherhash", 1.0),
            )
