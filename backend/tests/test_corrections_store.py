import pytest

from app.database import corrections_store as store


@pytest.fixture(autouse=True)
def isolated_storage(tmp_path, monkeypatch):
    monkeypatch.setattr(store, "_PATH", tmp_path / "content_flags.json")
    yield


class TestAddFlag:
    def test_adds_a_flag_with_a_generated_id_and_open_status(self):
        flag = store.add_flag("raga", "Yaman", "aroh looks wrong", submitted_by="user1")
        assert flag.id
        assert flag.content_type == "raga"
        assert flag.content_id == "Yaman"
        assert flag.note == "aroh looks wrong"
        assert flag.submitted_by == "user1"
        assert flag.status == "open"

    def test_allows_an_anonymous_submitter(self):
        flag = store.add_flag("taal", "Teentaal", "theka seems off", submitted_by=None)
        assert flag.submitted_by is None

    def test_persists_across_separate_calls(self):
        store.add_flag("raga", "Yaman", "first flag", submitted_by="a")
        store.add_flag("raga", "Bhupali", "second flag", submitted_by="b")
        flags = store.list_flags()
        assert len(flags) == 2

    def test_never_mutates_or_removes_a_prior_flag_when_adding_a_new_one(self):
        first = store.add_flag("raga", "Yaman", "first flag", submitted_by="a")
        store.add_flag("raga", "Bhupali", "second flag", submitted_by="b")
        flags = store.list_flags()
        preserved = next(f for f in flags if f["id"] == first.id)
        assert preserved["note"] == "first flag"
        assert preserved["status"] == "open"


class TestListFlags:
    def test_returns_an_empty_list_when_nothing_is_flagged(self):
        assert store.list_flags() == []

    def test_filters_by_content_type(self):
        store.add_flag("raga", "Yaman", "raga note", submitted_by="a")
        store.add_flag("taal", "Teentaal", "taal note", submitted_by="a")
        flags = store.list_flags(content_type="taal")
        assert len(flags) == 1
        assert flags[0]["content_type"] == "taal"

    def test_filters_by_content_id(self):
        store.add_flag("raga", "Yaman", "about Yaman", submitted_by="a")
        store.add_flag("raga", "Bhupali", "about Bhupali", submitted_by="a")
        flags = store.list_flags(content_id="Bhupali")
        assert len(flags) == 1
        assert flags[0]["content_id"] == "Bhupali"

    def test_filters_by_both_content_type_and_content_id_together(self):
        store.add_flag("raga", "Yaman", "raga flag", submitted_by="a")
        store.add_flag("taal", "Yaman", "same id, different type", submitted_by="a")
        flags = store.list_flags(content_type="raga", content_id="Yaman")
        assert len(flags) == 1
        assert flags[0]["content_type"] == "raga"

    def test_returns_flags_most_recently_created_first(self):
        import time

        first = store.add_flag("raga", "Yaman", "first", submitted_by="a")
        time.sleep(0.01)
        second = store.add_flag("raga", "Yaman", "second", submitted_by="a")
        flags = store.list_flags()
        assert flags[0]["id"] == second.id
        assert flags[1]["id"] == first.id

    def test_returns_an_empty_list_for_corrupt_storage_instead_of_raising(self):
        store._PATH.parent.mkdir(parents=True, exist_ok=True)
        store._PATH.write_text("{not valid json")
        assert store.list_flags() == []
