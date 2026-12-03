import json
import threading

import pytest

from app.database import guru_store, repository
from app.llm import guru_tools
from app.llm.taal_builder_agent import TaalGenerationError


@pytest.fixture(autouse=True)
def isolated_stores(tmp_path, monkeypatch):
    monkeypatch.setattr(guru_store, "GURU_DIR", tmp_path)
    monkeypatch.setattr(guru_store, "_sessions", {})
    monkeypatch.setattr(repository, "_jobs", {})
    yield


class TestListRagas:
    def test_returns_every_raga_with_the_expected_fields(self):
        data = json.loads(guru_tools.list_ragas())
        assert len(data) > 0
        assert all({"name", "thaat", "jati", "notes"} <= set(entry.keys()) for entry in data)
        assert any(r["name"] == "Yaman" for r in data)


class TestGetRagaDetails:
    def test_returns_full_details_for_a_known_raga(self):
        data = json.loads(guru_tools.get_raga_details("Yaman"))
        assert data["name"] == "Yaman"
        assert "aroh" in data and "pakad" in data

    def test_returns_an_error_listing_available_ragas_for_an_unknown_one(self):
        data = json.loads(guru_tools.get_raga_details("NotARealRaga"))
        assert "error" in data
        assert "Yaman" in data["error"]


class TestGetPhraseTool:
    def test_returns_a_structured_exercise_payload_for_a_valid_request(self):
        text, side_channel = guru_tools.get_phrase_tool("Yaman", "pakad")
        assert json.loads(text)["raga"] == "Yaman"
        assert side_channel["kind"] == "exercise"
        assert side_channel["data"]["phrase_type"] == "pakad"

    def test_returns_an_error_and_no_side_channel_for_an_unknown_raga(self):
        text, side_channel = guru_tools.get_phrase_tool("NotARealRaga", "pakad")
        assert "error" in json.loads(text)
        assert side_channel is None

    def test_returns_an_error_and_no_side_channel_for_an_unknown_phrase_type(self):
        text, side_channel = guru_tools.get_phrase_tool("Yaman", "not_a_real_phrase_type")
        assert "error" in json.loads(text)
        assert side_channel is None


class TestListAndGetTaals:
    def test_list_taals_includes_teentaal(self):
        data = json.loads(guru_tools.list_taals())
        names = [t["name"] for t in data]
        assert "Teentaal" in names

    def test_get_taal_details_for_a_known_taal(self):
        data = json.loads(guru_tools.get_taal_details("Teentaal"))
        assert data["matras"] == 16

    def test_get_taal_details_for_an_unknown_taal_lists_available_ones(self):
        data = json.loads(guru_tools.get_taal_details("NotARealTaal"))
        assert "error" in data
        assert "Teentaal" in data["error"]


class TestGetPracticeProgress:
    def test_reports_no_attempts_for_a_new_session(self):
        data = json.loads(guru_tools.get_practice_progress("s1"))
        assert data["attempts"] == []
        assert "note" in data

    def test_reports_recorded_attempts(self):
        guru_store.record_attempt("s1", "Yaman", "pakad", 0.8, missing=[], extra=[])
        data = json.loads(guru_tools.get_practice_progress("s1"))
        assert len(data["attempts"]) == 1
        assert data["attempts"][0]["raga"] == "Yaman"


class TestSearchKnowledgeBase:
    def test_delegates_to_the_knowledge_base_search(self, monkeypatch):
        monkeypatch.setattr(guru_tools, "_search_kb", lambda query: f"results for {query}")
        assert guru_tools.search_knowledge_base("meend") == "results for meend"


class TestGetRecordingObservations:
    def test_reports_unlinked_when_no_job_is_linked(self):
        data = json.loads(guru_tools.get_recording_observations("s1"))
        assert data["linked"] is False

    def test_reports_unlinked_when_the_linked_job_no_longer_exists(self):
        guru_store.set_linked_job("s1", "not-a-real-job")
        data = json.loads(guru_tools.get_recording_observations("s1"))
        assert data["linked"] is False

    def test_reports_unlinked_when_the_linked_job_has_no_result_yet(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav")
        guru_store.set_linked_job("s1", "j1")
        data = json.loads(guru_tools.get_recording_observations("s1"))
        assert data["linked"] is False

    def test_reports_measured_observations_from_the_linked_jobs_result(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav")
        repository.update_job("j1", result={
            "swar_events": [
                {"confidence": 0.9, "deviation_cents": 10.0},
                {"confidence": 0.9, "deviation_cents": -20.0},
                {"confidence": 0.1, "deviation_cents": 999.0},  # low-confidence, excluded from the mean
            ],
            "tonic": {"confidence": 0.95},
            "rhythm": {"beat_times": [0.0, 0.5], "tempo_bpm": 120.0},
        })
        guru_store.set_linked_job("s1", "j1")
        data = json.loads(guru_tools.get_recording_observations("s1"))
        assert data["linked"] is True
        assert data["note_count"] == 3
        assert data["low_confidence_note_count"] == 1
        assert data["mean_absolute_pitch_deviation_cents_on_confident_notes"] == 15.0
        assert data["tonic_confidence"] == 0.95
        assert data["rhythm_detected"] is True
        assert data["estimated_tempo_bpm"] == 120.0

    def test_reports_no_mean_deviation_when_every_note_is_low_confidence(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav")
        repository.update_job("j1", result={
            "swar_events": [{"confidence": 0.1, "deviation_cents": 10.0}],
            "tonic": {},
            "rhythm": None,
        })
        guru_store.set_linked_job("s1", "j1")
        data = json.loads(guru_tools.get_recording_observations("s1"))
        assert data["mean_absolute_pitch_deviation_cents_on_confident_notes"] is None
        assert data["rhythm_detected"] is False


class TestBuildCustomTaalTool:
    def test_returns_a_summary_and_side_channel_on_success(self, monkeypatch):
        matras = [{"role": "sam", "bols": ["dha"]}, {"role": "none", "bols": ["ge"]}]
        monkeypatch.setattr(guru_tools, "generate_taal_structure", lambda description: matras)
        text, side_channel = guru_tools.build_custom_taal_tool("teentaal, 1 avartan")
        summary = json.loads(text)
        assert summary["matra_count"] == 2
        assert side_channel["kind"] == "custom_taal"
        assert side_channel["data"]["matras"] == matras

    def test_returns_an_error_and_no_side_channel_on_failure(self, monkeypatch):
        def boom(description):
            raise TaalGenerationError("could not generate")
        monkeypatch.setattr(guru_tools, "generate_taal_structure", boom)
        text, side_channel = guru_tools.build_custom_taal_tool("a bad description")
        assert "error" in json.loads(text)
        assert side_channel is None


class TestDispatch:
    def test_dispatches_to_list_ragas(self):
        text, side_channel = guru_tools.dispatch("list_ragas", {}, "s1")
        assert len(json.loads(text)) > 0
        assert side_channel is None

    def test_dispatches_to_get_raga_details_with_args(self):
        text, _ = guru_tools.dispatch("get_raga_details", {"raga_name": "Yaman"}, "s1")
        assert json.loads(text)["name"] == "Yaman"

    def test_dispatches_to_get_phrase_defaulting_phrase_type_to_pakad(self):
        text, side_channel = guru_tools.dispatch("get_phrase", {"raga_name": "Yaman"}, "s1")
        assert json.loads(text)["phrase_type"] == "pakad"
        assert side_channel["kind"] == "exercise"

    def test_dispatches_to_get_practice_progress_using_the_given_session_id(self):
        guru_store.record_attempt("s1", "Yaman", "pakad", 0.8, missing=[], extra=[])
        text, _ = guru_tools.dispatch("get_practice_progress", {}, "s1")
        assert len(json.loads(text)["attempts"]) == 1

    def test_dispatches_to_get_recording_observations_using_the_given_session_id(self):
        text, _ = guru_tools.dispatch("get_recording_observations", {}, "s1")
        assert json.loads(text)["linked"] is False

    def test_returns_an_error_for_an_unknown_tool_name(self):
        text, side_channel = guru_tools.dispatch("not_a_real_tool", {}, "s1")
        assert "error" in json.loads(text)
        assert side_channel is None
