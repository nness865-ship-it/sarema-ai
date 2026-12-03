import io

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.analysis.phrase_evaluation import PhraseEvaluation
from app.api import guru
from app.database import guru_store, repository
from app.database.users import User
from app.llm.bandish_resetter_agent import BandishResetError
from app.llm.taal_builder_agent import TaalGenerationError
from app.utils.auth import get_optional_user

OWNER = User(id=1, username="owner", display_name="Owner", password_hash="x", created_at=0.0)
OTHER = User(id=2, username="other", display_name="Other", password_hash="x", created_at=0.0)


@pytest.fixture(autouse=True)
def isolated_stores(tmp_path, monkeypatch):
    monkeypatch.setattr(guru_store, "GURU_DIR", tmp_path)
    monkeypatch.setattr(guru_store, "_sessions", {})
    monkeypatch.setattr(repository, "_jobs", {})
    yield


def make_client(current_user=None):
    app = FastAPI()
    app.include_router(guru.router, prefix="/api")
    app.dependency_overrides[get_optional_user] = lambda: current_user
    return TestClient(app)


FAKE_EVAL = PhraseEvaluation(score=0.75, target_sargam=["Sa", "Re"], sung_sargam=["Sa", "Re"], missing=[], extra=[])


class TestDescribeToolCall:
    def test_uses_the_labeled_description_for_a_known_tool(self):
        text = guru._describe_tool_call({"name": "list_ragas", "args": {}})
        assert text == "Looked up the full raga list"

    def test_fills_in_arguments_for_a_parameterized_label(self):
        text = guru._describe_tool_call({"name": "get_raga_details", "args": {"raga_name": "Yaman"}})
        assert "Yaman" in text

    def test_falls_back_to_a_generic_label_for_an_unknown_tool(self):
        text = guru._describe_tool_call({"name": "some_new_tool", "args": {}})
        assert text == "Used the some_new_tool tool"

    def test_falls_back_to_a_generic_label_when_the_label_function_itself_raises(self):
        # args missing in an unexpected way shouldn't ever surface a 500
        text = guru._describe_tool_call({"name": "get_raga_details", "args": None})
        assert text == "Used the get_raga_details tool"


class TestSplitSidePayload:
    def test_returns_none_none_for_no_payload(self):
        assert guru._split_side_payload(None) == (None, None)

    def test_splits_an_exercise_payload_into_the_first_slot(self):
        payload = {"kind": "exercise", "data": {"raga": "Yaman"}}
        assert guru._split_side_payload(payload) == ({"raga": "Yaman"}, None)

    def test_splits_a_custom_taal_payload_into_the_second_slot(self):
        payload = {"kind": "custom_taal", "data": {"matras": [{"role": "sam", "bols": ["dha"]}]}}
        assert guru._split_side_payload(payload) == (None, [{"role": "sam", "bols": ["dha"]}])

    def test_returns_none_none_for_an_unrecognized_kind(self):
        payload = {"kind": "something_else", "data": {}}
        assert guru._split_side_payload(payload) == (None, None)


class TestGetRagas:
    def test_lists_ragas_with_the_expected_shape(self):
        resp = make_client().get("/api/guru/ragas")
        assert resp.status_code == 200
        assert any(r["name"] == "Yaman" for r in resp.json())


class TestGetRagaPhrase:
    def test_returns_notes_for_a_valid_request(self):
        resp = make_client().get("/api/guru/phrase", params={"raga_name": "Yaman", "phrase_type": "pakad"})
        assert resp.status_code == 200
        assert resp.json()["raga"] == "Yaman"

    def test_400s_for_an_invalid_phrase_type(self):
        resp = make_client().get("/api/guru/phrase", params={"raga_name": "Yaman", "phrase_type": "bogus"})
        assert resp.status_code == 400

    def test_400s_for_an_unknown_raga(self):
        resp = make_client().get("/api/guru/phrase", params={"raga_name": "NotARealRaga"})
        assert resp.status_code == 400


class TestEvaluateGuruAttempt:
    def _post(self, client, **form):
        form.setdefault("tonic_hz", "261.6")
        form.setdefault("raga_name", "Yaman")
        return client.post(
            "/api/guru/evaluate",
            files={"file": ("take.webm", io.BytesIO(b"fake audio"), "audio/webm")},
            data=form,
        )

    def test_rejects_a_non_positive_tonic(self, monkeypatch):
        client = make_client()
        resp = self._post(client, tonic_hz="0")
        assert resp.status_code == 400

    def test_rejects_an_invalid_phrase_type(self):
        client = make_client()
        resp = self._post(client, phrase_type="bogus")
        assert resp.status_code == 400

    def test_rejects_an_unknown_raga(self):
        client = make_client()
        resp = self._post(client, raga_name="NotARealRaga")
        assert resp.status_code == 400

    def test_returns_422_when_the_recording_cannot_be_analyzed(self, monkeypatch):
        def boom(path):
            raise RuntimeError("bad audio")
        monkeypatch.setattr(guru, "load_audio", boom)
        client = make_client()
        resp = self._post(client)
        assert resp.status_code == 422

    def test_returns_the_evaluation_result_on_success(self, monkeypatch):
        monkeypatch.setattr(guru, "load_audio", lambda path: type("A", (), {"y": None, "sr": 16000})())
        monkeypatch.setattr(guru, "track_pitch", lambda y, sr: object())
        monkeypatch.setattr(guru, "transcribe_swars", lambda pitch_track, tonic_hz: type("T", (), {"events": []})())
        monkeypatch.setattr(guru, "evaluate_attempt", lambda target, events: FAKE_EVAL)
        client = make_client()
        resp = self._post(client)
        assert resp.status_code == 200
        assert resp.json()["score"] == 0.75

    def test_does_not_record_an_attempt_when_memory_is_disabled(self, monkeypatch):
        monkeypatch.setattr(guru, "load_audio", lambda path: type("A", (), {"y": None, "sr": 16000})())
        monkeypatch.setattr(guru, "track_pitch", lambda y, sr: object())
        monkeypatch.setattr(guru, "transcribe_swars", lambda pitch_track, tonic_hz: type("T", (), {"events": []})())
        monkeypatch.setattr(guru, "evaluate_attempt", lambda target, events: FAKE_EVAL)
        client = make_client()
        self._post(client, session_id="s1")
        session = guru_store.get_or_create("s1")
        assert session.attempts == []

    def test_records_an_attempt_when_memory_is_enabled(self, monkeypatch):
        monkeypatch.setattr(guru, "load_audio", lambda path: type("A", (), {"y": None, "sr": 16000})())
        monkeypatch.setattr(guru, "track_pitch", lambda y, sr: object())
        monkeypatch.setattr(guru, "transcribe_swars", lambda pitch_track, tonic_hz: type("T", (), {"events": []})())
        monkeypatch.setattr(guru, "evaluate_attempt", lambda target, events: FAKE_EVAL)
        guru_store.set_memory_settings("s1", memory_enabled=True)
        client = make_client()
        self._post(client, session_id="s1")
        session = guru_store.get_or_create("s1")
        assert len(session.attempts) == 1
        assert session.attempts[0].score == 0.75


class TestGuruChat:
    def test_rejects_an_empty_message(self):
        resp = make_client().post("/api/guru/chat", json={"session_id": "s1", "message": "   "})
        assert resp.status_code == 400

    def test_returns_503_when_the_model_call_fails(self, monkeypatch):
        def boom(session_id, history, message, goals):
            raise RuntimeError("ollama down")
        monkeypatch.setattr(guru, "run_turn", boom)
        resp = make_client().post("/api/guru/chat", json={"session_id": "s1", "message": "hello"})
        assert resp.status_code == 503

    def test_returns_the_reply_and_persists_new_messages(self, monkeypatch):
        new_messages = [{"role": "user", "content": "hello"}, {"role": "assistant", "content": "hi there"}]
        monkeypatch.setattr(guru, "run_turn", lambda session_id, history, message, goals: ("hi there", None, new_messages, []))
        resp = make_client().post("/api/guru/chat", json={"session_id": "s1", "message": "hello"})
        assert resp.status_code == 200
        assert resp.json()["reply"] == "hi there"
        session = guru_store.get_or_create("s1")
        assert session.messages == new_messages

    def test_includes_plain_language_actions_from_the_tool_log(self, monkeypatch):
        tool_log = [{"name": "list_ragas", "args": {}}]
        monkeypatch.setattr(guru, "run_turn", lambda session_id, history, message, goals: ("ok", None, [], tool_log))
        resp = make_client().post("/api/guru/chat", json={"session_id": "s1", "message": "hello"})
        assert resp.json()["actions"] == ["Looked up the full raga list"]

    def test_splits_an_exercise_side_payload_into_the_response(self, monkeypatch):
        side_payload = {"kind": "exercise", "data": {"raga": "Yaman"}}
        monkeypatch.setattr(guru, "run_turn", lambda session_id, history, message, goals: ("ok", side_payload, [], []))
        resp = make_client().post("/api/guru/chat", json={"session_id": "s1", "message": "hello"})
        body = resp.json()
        assert body["exercise"] == {"raga": "Yaman"}
        assert body["built_taal"] is None

    def test_passes_goals_only_when_memory_is_enabled(self, monkeypatch):
        captured = {}

        def fake_run_turn(session_id, history, message, goals):
            captured["goals"] = goals
            return "ok", None, [], []

        monkeypatch.setattr(guru, "run_turn", fake_run_turn)
        guru_store.set_memory_settings("s1", memory_enabled=False, goals="learn Yaman")
        make_client().post("/api/guru/chat", json={"session_id": "s1", "message": "hello"})
        assert captured["goals"] == ""

        guru_store.set_memory_settings("s1", memory_enabled=True)
        make_client().post("/api/guru/chat", json={"session_id": "s1", "message": "hello"})
        assert captured["goals"] == "learn Yaman"


class TestGuruChatImage:
    def _post(self, client, **form):
        form.setdefault("session_id", "s1")
        return client.post(
            "/api/guru/chat/image",
            files={"file": ("photo.jpg", io.BytesIO(b"fake image bytes"), "image/jpeg")},
            data=form,
        )

    def test_returns_503_when_the_vision_model_fails(self, monkeypatch):
        def boom(path, question):
            raise RuntimeError("vision model down")
        monkeypatch.setattr(guru, "describe_image", boom)
        resp = self._post(make_client())
        assert resp.status_code == 503

    def test_returns_503_when_the_chat_model_fails_after_a_successful_vision_call(self, monkeypatch):
        monkeypatch.setattr(guru, "describe_image", lambda path, question: "a tanpura")
        def boom(session_id, history, message, goals):
            raise RuntimeError("ollama down")
        monkeypatch.setattr(guru, "run_turn", boom)
        resp = self._post(make_client())
        assert resp.status_code == 503

    def test_returns_the_image_description_and_reply_on_success(self, monkeypatch):
        monkeypatch.setattr(guru, "describe_image", lambda path, question: "a tanpura on a stand")
        new_messages = [{"role": "user", "content": "whatever the raw prompt was"}, {"role": "assistant", "content": "nice tanpura!"}]
        monkeypatch.setattr(guru, "run_turn", lambda session_id, history, message, goals: ("nice tanpura!", None, new_messages, []))
        resp = self._post(make_client(), message="what is this?")
        assert resp.status_code == 200
        body = resp.json()
        assert body["image_description"] == "a tanpura on a stand"
        assert body["reply"] == "nice tanpura!"

    def test_stores_a_clean_display_message_rather_than_the_raw_vision_prompt(self, monkeypatch):
        monkeypatch.setattr(guru, "describe_image", lambda path, question: "a tanpura on a stand")
        new_messages = [{"role": "user", "content": "[I shared an image...]"}, {"role": "assistant", "content": "ok"}]
        monkeypatch.setattr(guru, "run_turn", lambda session_id, history, message, goals: ("ok", None, new_messages, []))
        self._post(make_client(), message="what is this?")
        session = guru_store.get_or_create("s1")
        assert session.messages[0]["content"] == "📷 what is this?"

    def test_uses_a_placeholder_display_message_when_no_question_was_asked(self, monkeypatch):
        monkeypatch.setattr(guru, "describe_image", lambda path, question: "a tanpura")
        new_messages = [{"role": "user", "content": "raw prompt"}, {"role": "assistant", "content": "ok"}]
        monkeypatch.setattr(guru, "run_turn", lambda session_id, history, message, goals: ("ok", None, new_messages, []))
        self._post(make_client(), message="")
        session = guru_store.get_or_create("s1")
        assert session.messages[0]["content"] == "📷 (shared an image)"


class TestGuruChatHistory:
    def test_returns_only_user_and_assistant_messages_with_content(self):
        session = guru_store.get_or_create("s1")
        session.messages = [
            {"role": "system", "content": "system prompt"},
            {"role": "user", "content": "hello"},
            {"role": "assistant", "content": "hi"},
            {"role": "tool", "content": "tool output"},
            {"role": "assistant", "content": ""},
        ]
        guru_store.save(session)
        resp = make_client().get("/api/guru/chat/history", params={"session_id": "s1"})
        assert resp.json()["messages"] == [
            {"role": "user", "content": "hello"},
            {"role": "assistant", "content": "hi"},
        ]


class TestGuruChatReset:
    def test_resets_the_session(self):
        session = guru_store.get_or_create("s1")
        session.messages = [{"role": "user", "content": "hello"}]
        guru_store.save(session)
        resp = make_client().post("/api/guru/chat/reset", params={"session_id": "s1"})
        assert resp.status_code == 200
        assert guru_store.get_or_create("s1").messages == []


class TestGuruProgress:
    def test_returns_recorded_attempts(self):
        guru_store.record_attempt("s1", "Yaman", "pakad", 0.5, missing=[], extra=[])
        resp = make_client().get("/api/guru/progress", params={"session_id": "s1"})
        assert len(resp.json()["attempts"]) == 1


class TestGuruLinkRecording:
    def test_links_a_job_the_caller_owns(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        resp = make_client(OWNER).post("/api/guru/link_recording", json={"session_id": "s1", "job_id": "j1"})
        assert resp.status_code == 200
        assert guru_store.get_or_create("s1").linked_job_id == "j1"

    def test_404s_for_a_job_owned_by_someone_else(self):
        repository.create_job("j1", "a.wav", "/tmp/a.wav", user_id=OWNER.id)
        resp = make_client(OTHER).post("/api/guru/link_recording", json={"session_id": "s1", "job_id": "j1"})
        assert resp.status_code == 404

    def test_404s_for_an_unknown_job(self):
        resp = make_client(OWNER).post("/api/guru/link_recording", json={"session_id": "s1", "job_id": "nope"})
        assert resp.status_code == 404


class TestGuruMemory:
    def test_returns_the_memory_snapshot(self):
        guru_store.set_memory_settings("s1", memory_enabled=True, goals="learn Yaman")
        resp = make_client().get("/api/guru/memory", params={"session_id": "s1"})
        body = resp.json()
        assert body["memory_enabled"] is True
        assert body["goals"] == "learn Yaman"

    def test_settings_updates_and_returns_the_new_snapshot(self):
        resp = make_client().post("/api/guru/memory/settings", json={"session_id": "s1", "memory_enabled": True, "goals": "learn Bhupali"})
        body = resp.json()
        assert body["memory_enabled"] is True
        assert body["goals"] == "learn Bhupali"

    def test_clear_wipes_attempts_and_goals(self):
        guru_store.set_memory_settings("s1", memory_enabled=True, goals="learn Yaman")
        guru_store.record_attempt("s1", "Yaman", "pakad", 0.5, missing=[], extra=[])
        resp = make_client().post("/api/guru/memory/clear", json={"session_id": "s1"})
        body = resp.json()
        assert body["goals"] == ""
        assert body["attempts"] == []


class TestGuruBuildTaal:
    def test_returns_matras_on_success(self, monkeypatch):
        monkeypatch.setattr(guru, "generate_taal_structure", lambda description: [{"role": "sam", "bols": ["dha"]}])
        resp = make_client().post("/api/guru/build_taal", json={"description": "teentaal"})
        assert resp.status_code == 200
        assert resp.json()["matras"] == [{"role": "sam", "bols": ["dha"]}]

    def test_returns_422_on_a_generation_error(self, monkeypatch):
        def boom(description):
            raise TaalGenerationError("couldn't generate that")
        monkeypatch.setattr(guru, "generate_taal_structure", boom)
        resp = make_client().post("/api/guru/build_taal", json={"description": "bogus"})
        assert resp.status_code == 422


class TestGuruReimagineBandish:
    def test_returns_matras_on_success(self, monkeypatch):
        monkeypatch.setattr(guru, "reimagine_bandish", lambda description, target_taal: [{"role": "sam", "notes": []}])
        resp = make_client().post("/api/guru/reimagine_bandish", json={"description": "a bandish", "target_taal": "Teentaal"})
        assert resp.status_code == 200
        assert resp.json()["matras"] == [{"role": "sam", "notes": []}]

    def test_returns_422_on_a_reset_error(self, monkeypatch):
        def boom(description, target_taal):
            raise BandishResetError("not enough detail")
        monkeypatch.setattr(guru, "reimagine_bandish", boom)
        resp = make_client().post("/api/guru/reimagine_bandish", json={"description": "x", "target_taal": "Teentaal"})
        assert resp.status_code == 422
