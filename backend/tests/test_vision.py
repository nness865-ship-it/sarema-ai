import pytest

from app.llm import vision


class FakeMessage:
    def __init__(self, content):
        self.content = content


class TestDescribeImage:
    def test_returns_the_models_description(self, monkeypatch):
        monkeypatch.setattr(vision, "llm_chat", lambda **kw: {"message": FakeMessage("a tanpura on a stand")})
        assert vision.describe_image("/tmp/photo.jpg") == "a tanpura on a stand"

    def test_passes_the_image_path_to_the_model(self, monkeypatch):
        captured = {}

        def fake_chat(**kw):
            captured["images"] = kw["messages"][0]["images"]
            return {"message": FakeMessage("ok")}

        monkeypatch.setattr(vision, "llm_chat", fake_chat)
        vision.describe_image("/tmp/photo.jpg")
        assert captured["images"] == ["/tmp/photo.jpg"]

    def test_unloads_the_model_immediately_after_the_call(self, monkeypatch):
        captured = {}

        def fake_chat(**kw):
            captured["keep_alive"] = kw["keep_alive"]
            return {"message": FakeMessage("ok")}

        monkeypatch.setattr(vision, "llm_chat", fake_chat)
        vision.describe_image("/tmp/photo.jpg")
        assert captured["keep_alive"] == 0

    def test_does_not_append_a_question_clause_when_none_given(self, monkeypatch):
        captured = {}

        def fake_chat(**kw):
            captured["prompt"] = kw["messages"][0]["content"]
            return {"message": FakeMessage("ok")}

        monkeypatch.setattr(vision, "llm_chat", fake_chat)
        vision.describe_image("/tmp/photo.jpg")
        assert captured["prompt"] == vision.DESCRIBE_PROMPT

    def test_appends_the_students_question_when_given(self, monkeypatch):
        captured = {}

        def fake_chat(**kw):
            captured["prompt"] = kw["messages"][0]["content"]
            return {"message": FakeMessage("ok")}

        monkeypatch.setattr(vision, "llm_chat", fake_chat)
        vision.describe_image("/tmp/photo.jpg", user_question="what raga is this notation in?")
        assert "what raga is this notation in?" in captured["prompt"]
        assert captured["prompt"].startswith(vision.DESCRIBE_PROMPT)

    def test_ignores_a_whitespace_only_question(self, monkeypatch):
        captured = {}

        def fake_chat(**kw):
            captured["prompt"] = kw["messages"][0]["content"]
            return {"message": FakeMessage("ok")}

        monkeypatch.setattr(vision, "llm_chat", fake_chat)
        vision.describe_image("/tmp/photo.jpg", user_question="   ")
        assert captured["prompt"] == vision.DESCRIBE_PROMPT

    def test_falls_back_to_a_placeholder_when_the_model_returns_no_content(self, monkeypatch):
        monkeypatch.setattr(vision, "llm_chat", lambda **kw: {"message": FakeMessage("")})
        result = vision.describe_image("/tmp/photo.jpg")
        assert "no description" in result

    def test_reraises_when_the_underlying_call_fails(self, monkeypatch):
        def boom(**kw):
            raise RuntimeError("model not loaded")

        monkeypatch.setattr(vision, "llm_chat", boom)
        with pytest.raises(RuntimeError):
            vision.describe_image("/tmp/photo.jpg")
