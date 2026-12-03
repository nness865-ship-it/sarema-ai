import pytest

import app.llm.provider as provider


class TestChat:
    def test_calls_ollama_chat_with_model_and_messages_only_by_default(self, monkeypatch):
        captured = {}
        monkeypatch.setattr(provider.ollama, "chat", lambda **kw: captured.update(kw) or {"message": "ok"})
        provider.chat("llama3", [{"role": "user", "content": "hi"}])
        assert captured == {"model": "llama3", "messages": [{"role": "user", "content": "hi"}]}

    def test_includes_tools_only_when_given(self, monkeypatch):
        captured = {}
        monkeypatch.setattr(provider.ollama, "chat", lambda **kw: captured.update(kw))
        tools = [{"type": "function", "function": {"name": "list_ragas"}}]
        provider.chat("llama3", [], tools=tools)
        assert captured["tools"] == tools

    def test_includes_format_only_when_given(self, monkeypatch):
        captured = {}
        monkeypatch.setattr(provider.ollama, "chat", lambda **kw: captured.update(kw))
        provider.chat("llama3", [], format="json")
        assert captured["format"] == "json"

    def test_includes_options_only_when_given(self, monkeypatch):
        captured = {}
        monkeypatch.setattr(provider.ollama, "chat", lambda **kw: captured.update(kw))
        provider.chat("llama3", [], options={"keep_alive": 0})
        assert captured["options"] == {"keep_alive": 0}

    def test_omits_tools_format_and_options_when_none(self, monkeypatch):
        captured = {}
        monkeypatch.setattr(provider.ollama, "chat", lambda **kw: captured.update(kw))
        provider.chat("llama3", [])
        assert "tools" not in captured
        assert "format" not in captured
        assert "options" not in captured

    def test_returns_whatever_ollama_chat_returns(self, monkeypatch):
        monkeypatch.setattr(provider.ollama, "chat", lambda **kw: {"message": {"content": "hello"}})
        result = provider.chat("llama3", [])
        assert result == {"message": {"content": "hello"}}

    def test_raises_for_an_unsupported_provider(self, monkeypatch):
        monkeypatch.setattr(provider, "LLM_PROVIDER", "openai")
        with pytest.raises(RuntimeError, match="openai"):
            provider.chat("gpt-4", [])

    def test_does_not_call_ollama_at_all_for_an_unsupported_provider(self, monkeypatch):
        called = []
        monkeypatch.setattr(provider.ollama, "chat", lambda **kw: called.append(kw))
        monkeypatch.setattr(provider, "LLM_PROVIDER", "openai")
        with pytest.raises(RuntimeError):
            provider.chat("gpt-4", [])
        assert called == []
