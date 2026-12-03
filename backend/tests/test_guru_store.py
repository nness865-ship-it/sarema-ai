import json

import pytest

from app.database import guru_store as store


@pytest.fixture(autouse=True)
def isolated_store(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "GURU_DIR", tmp_path)
    monkeypatch.setattr(store, "_sessions", {})
    yield


class TestGetOrCreate:
    def test_creates_a_fresh_session_when_none_exists(self):
        session = store.get_or_create("s1")
        assert session.session_id == "s1"
        assert session.messages == []
        assert session.memory_enabled is False

    def test_returns_the_same_in_memory_object_on_a_second_call(self):
        first = store.get_or_create("s1")
        second = store.get_or_create("s1")
        assert first is second

    def test_loads_a_session_persisted_on_disk_when_not_cached_in_memory(self):
        store.save(store.GuruSession(session_id="s1", goals="learn Yaman"))
        store._sessions.clear()  # simulate a fresh process with nothing cached
        reloaded = store.get_or_create("s1")
        assert reloaded.goals == "learn Yaman"

    def test_falls_back_to_a_fresh_session_on_a_corrupted_disk_file(self):
        store._path("s1").write_text("not valid json {{{")
        session = store.get_or_create("s1")
        assert session.session_id == "s1"
        assert session.goals == ""

    def test_sanitizes_the_session_id_when_building_a_file_path(self):
        path = store._path("../../etc/passwd")
        assert path.parent == store.GURU_DIR
        assert ".." not in path.name
        assert "/" not in path.name


class TestSave:
    def test_persists_the_session_to_disk(self):
        session = store.GuruSession(session_id="s1", goals="practice taans")
        store.save(session)
        on_disk = json.loads(store._path("s1").read_text())
        assert on_disk["goals"] == "practice taans"

    def test_updates_updated_at(self):
        session = store.GuruSession(session_id="s1", updated_at=0.0)
        store.save(session)
        assert session.updated_at > 0.0

    def test_truncates_stored_messages_to_the_max_on_disk(self):
        many_messages = [{"role": "user", "content": str(i)} for i in range(store.MAX_STORED_MESSAGES + 10)]
        session = store.GuruSession(session_id="s1", messages=many_messages)
        store.save(session)
        on_disk = json.loads(store._path("s1").read_text())
        assert len(on_disk["messages"]) == store.MAX_STORED_MESSAGES
        # the most recent messages are kept, not the oldest
        assert on_disk["messages"][-1]["content"] == str(store.MAX_STORED_MESSAGES + 9)

    def test_does_not_truncate_the_in_memory_messages(self):
        many_messages = [{"role": "user", "content": str(i)} for i in range(store.MAX_STORED_MESSAGES + 10)]
        session = store.GuruSession(session_id="s1", messages=many_messages)
        store.save(session)
        assert len(session.messages) == store.MAX_STORED_MESSAGES + 10


class TestRecordAttemptAndProgressSummary:
    def test_record_attempt_appends_and_persists(self):
        store.record_attempt("s1", "Yaman", "pakad", 0.8, missing=["Ga"], extra=[])
        session = store.get_or_create("s1")
        assert len(session.attempts) == 1
        assert session.attempts[0].raga == "Yaman"
        assert session.attempts[0].score == 0.8

    def test_progress_summary_returns_dicts_not_dataclasses(self):
        store.record_attempt("s1", "Yaman", "pakad", 0.8, missing=[], extra=[])
        summary = store.progress_summary("s1")
        assert isinstance(summary[0], dict)
        assert summary[0]["raga"] == "Yaman"

    def test_progress_summary_respects_the_limit_and_keeps_the_most_recent(self):
        for i in range(5):
            store.record_attempt("s1", "Yaman", "pakad", float(i), missing=[], extra=[])
        summary = store.progress_summary("s1", limit=2)
        assert [a["score"] for a in summary] == [3.0, 4.0]


class TestMemorySettings:
    def test_set_memory_settings_updates_only_the_given_fields(self):
        store.set_memory_settings("s1", memory_enabled=True)
        store.set_memory_settings("s1", goals="learn Bhupali")
        session = store.get_or_create("s1")
        assert session.memory_enabled is True
        assert session.goals == "learn Bhupali"

    def test_set_memory_settings_leaves_fields_unset_when_none(self):
        store.set_memory_settings("s1", memory_enabled=True, goals="initial goal")
        store.set_memory_settings("s1")  # no changes
        session = store.get_or_create("s1")
        assert session.memory_enabled is True
        assert session.goals == "initial goal"


class TestMemorySnapshot:
    def test_reports_exactly_whats_stored(self):
        store.set_memory_settings("s1", memory_enabled=True, goals="learn Bhupali")
        store.record_attempt("s1", "Bhupali", "pakad", 0.5, missing=[], extra=[])
        store.set_linked_job("s1", "job-123")
        snapshot = store.memory_snapshot("s1")
        assert snapshot["memory_enabled"] is True
        assert snapshot["goals"] == "learn Bhupali"
        assert snapshot["linked_job_id"] == "job-123"
        assert len(snapshot["attempts"]) == 1


class TestClearMemory:
    def test_clears_attempts_goals_and_linked_job_but_keeps_messages(self):
        session = store.get_or_create("s1")
        session.messages = [{"role": "user", "content": "hello"}]
        store.save(session)
        store.set_memory_settings("s1", goals="some goal")
        store.record_attempt("s1", "Yaman", "pakad", 0.5, missing=[], extra=[])
        store.set_linked_job("s1", "job-123")

        store.clear_memory("s1")

        session = store.get_or_create("s1")
        assert session.attempts == []
        assert session.goals == ""
        assert session.linked_job_id is None
        assert session.messages == [{"role": "user", "content": "hello"}]


class TestResetSession:
    def test_wipes_everything_including_the_chat_transcript(self):
        session = store.get_or_create("s1")
        session.messages = [{"role": "user", "content": "hello"}]
        store.save(session)
        store.set_memory_settings("s1", goals="some goal")

        store.reset_session("s1")

        session = store.get_or_create("s1")
        assert session.messages == []
        assert session.goals == ""
