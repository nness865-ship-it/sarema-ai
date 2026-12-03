import json

import pytest

from app.llm import lyric_assistant_agent as agent
from app.llm.lyric_assistant_agent import LANGUAGES, THEMES, LyricAssistantError, generate_lyrics


class FakeMessage:
    def __init__(self, content):
        self.content = content


def fake_response(content):
    return {"message": FakeMessage(content)}


class TestGenerateLyrics:
    def test_returns_the_lines_from_a_well_formed_response(self, monkeypatch):
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: fake_response('{"lines": ["line one", "line two"]}'))
        lines = generate_lyrics(LANGUAGES[0], THEMES[0])
        assert lines == ["line one", "line two"]

    def test_falls_back_to_the_default_language_when_given_an_unknown_one(self, monkeypatch):
        captured = {}

        def fake_chat(**kw):
            captured["system"] = kw["messages"][0]["content"]
            return fake_response('{"lines": ["ok"]}')

        monkeypatch.setattr(agent, "llm_chat", fake_chat)
        generate_lyrics("Klingon", THEMES[0])
        assert f"Write in {LANGUAGES[0]}" in captured["system"]

    def test_falls_back_to_the_default_theme_when_given_an_unknown_one(self, monkeypatch):
        captured = {}

        def fake_chat(**kw):
            captured["system"] = kw["messages"][0]["content"]
            return fake_response('{"lines": ["ok"]}')

        monkeypatch.setattr(agent, "llm_chat", fake_chat)
        generate_lyrics(LANGUAGES[0], "not-a-real-theme")
        assert f"{THEMES[0]} theme" in captured["system"]

    def test_mentions_the_raga_in_the_system_prompt_when_given(self, monkeypatch):
        captured = {}

        def fake_chat(**kw):
            captured["system"] = kw["messages"][0]["content"]
            return fake_response('{"lines": ["ok"]}')

        monkeypatch.setattr(agent, "llm_chat", fake_chat)
        generate_lyrics(LANGUAGES[0], THEMES[0], raga_name="Yaman")
        assert "Raga Yaman" in captured["system"]

    def test_omits_any_raga_clause_when_none_given(self, monkeypatch):
        captured = {}

        def fake_chat(**kw):
            captured["system"] = kw["messages"][0]["content"]
            return fake_response('{"lines": ["ok"]}')

        monkeypatch.setattr(agent, "llm_chat", fake_chat)
        generate_lyrics(LANGUAGES[0], THEMES[0])
        assert "Raga" not in captured["system"]

    def test_raises_a_friendly_error_when_the_llm_call_itself_fails(self, monkeypatch):
        def boom(**kw):
            raise RuntimeError("connection refused")

        monkeypatch.setattr(agent, "llm_chat", boom)
        with pytest.raises(LyricAssistantError):
            generate_lyrics(LANGUAGES[0], THEMES[0])

    def test_raises_a_friendly_error_on_invalid_json(self, monkeypatch):
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: fake_response("not json at all"))
        with pytest.raises(LyricAssistantError):
            generate_lyrics(LANGUAGES[0], THEMES[0])

    def test_raises_a_friendly_error_when_the_lines_key_is_missing(self, monkeypatch):
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: fake_response('{"not_lines": []}'))
        with pytest.raises(LyricAssistantError):
            generate_lyrics(LANGUAGES[0], THEMES[0])

    def test_raises_a_friendly_error_when_lines_is_empty(self, monkeypatch):
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: fake_response('{"lines": []}'))
        with pytest.raises(LyricAssistantError):
            generate_lyrics(LANGUAGES[0], THEMES[0])

    def test_raises_a_friendly_error_when_lines_is_not_a_list(self, monkeypatch):
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: fake_response('{"lines": "a single string"}'))
        with pytest.raises(LyricAssistantError):
            generate_lyrics(LANGUAGES[0], THEMES[0])

    def test_strips_whitespace_from_each_line(self, monkeypatch):
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: fake_response('{"lines": ["  padded line  "]}'))
        lines = generate_lyrics(LANGUAGES[0], THEMES[0])
        assert lines == ["padded line"]

    def test_drops_blank_lines(self, monkeypatch):
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: fake_response('{"lines": ["real line", "   ", ""]}'))
        lines = generate_lyrics(LANGUAGES[0], THEMES[0])
        assert lines == ["real line"]

    def test_truncates_to_max_lines(self, monkeypatch):
        too_many = [f"line {i}" for i in range(agent.MAX_LINES + 5)]
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: fake_response(json.dumps({"lines": too_many})))
        lines = generate_lyrics(LANGUAGES[0], THEMES[0])
        assert len(lines) == agent.MAX_LINES
