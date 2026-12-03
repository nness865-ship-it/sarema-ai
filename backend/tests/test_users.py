import sqlite3
import threading

import pytest

from app.database import db, users


@pytest.fixture(autouse=True)
def isolated_db(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")
    monkeypatch.setattr(db, "_local", threading.local())
    db.init_db()
    yield


class TestCreateUser:
    def test_returns_a_user_with_an_assigned_id(self):
        user = users.create_user("learner1", "Learner One", "hashed-pw")
        assert user.id is not None
        assert user.username == "learner1"
        assert user.display_name == "Learner One"
        assert user.password_hash == "hashed-pw"

    def test_persists_the_user_so_it_can_be_looked_up_again(self):
        users.create_user("learner1", "Learner One", "hashed-pw")
        found = users.get_user_by_username("learner1")
        assert found is not None
        assert found.username == "learner1"

    def test_rejects_a_duplicate_username(self):
        users.create_user("learner1", "Learner One", "hashed-pw")
        with pytest.raises(sqlite3.IntegrityError):
            users.create_user("learner1", "Someone Else", "other-hash")


class TestGetUserByUsername:
    def test_returns_none_when_no_such_user_exists(self):
        assert users.get_user_by_username("nobody") is None

    def test_returns_the_matching_user(self):
        created = users.create_user("learner1", "Learner One", "hashed-pw")
        found = users.get_user_by_username("learner1")
        assert found.id == created.id


class TestGetUserById:
    def test_returns_none_for_an_unknown_id(self):
        assert users.get_user_by_id(999) is None

    def test_returns_the_matching_user(self):
        created = users.create_user("learner1", "Learner One", "hashed-pw")
        found = users.get_user_by_id(created.id)
        assert found is not None
        assert found.username == "learner1"


class TestDeleteUser:
    def test_removes_the_user_so_future_lookups_fail(self):
        created = users.create_user("learner1", "Learner One", "hashed-pw")
        users.delete_user(created.id)
        assert users.get_user_by_id(created.id) is None
        assert users.get_user_by_username("learner1") is None

    def test_is_a_no_op_for_a_user_that_does_not_exist(self):
        # must not raise
        users.delete_user(999)
