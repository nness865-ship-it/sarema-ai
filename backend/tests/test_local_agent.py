import pytest

from app.llm import local_agent as agent


class FakeFunction:
    def __init__(self, name, arguments):
        self.name = name
        self.arguments = arguments


class FakeToolCall:
    def __init__(self, name, arguments):
        self.function = FakeFunction(name, arguments)


class FakeMessage:
    def __init__(self, role="assistant", content="", tool_calls=None):
        self.role = role
        self.content = content
        self.tool_calls = tool_calls or []


def fake_response(message):
    return {"message": message}


class TestDetectRequestedPhrase:
    def test_returns_none_without_a_practice_intent_word(self):
        assert agent._detect_requested_phrase("Tell me about Yaman") is None

    def test_returns_none_without_a_recognizable_raga_name(self):
        assert agent._detect_requested_phrase("teach me something nice") is None

    def test_defaults_to_pakad_for_a_plain_practice_request(self):
        payload = agent._detect_requested_phrase("teach me Yaman")
        assert payload["kind"] == "exercise"
        assert payload["data"]["phrase_type"] == "pakad"
        assert payload["data"]["raga"] == "Yaman"

    def test_picks_taan_when_the_message_asks_for_something_more_advanced(self):
        payload = agent._detect_requested_phrase("teach me a taan for Yaman")
        assert payload["data"]["phrase_type"] == "taan"

    def test_picks_aroh_when_explicitly_asked_for_the_ascent(self):
        payload = agent._detect_requested_phrase("teach me the aroh of Yaman")
        assert payload["data"]["phrase_type"] == "aroh"

    def test_picks_avroh_when_explicitly_asked_for_the_descent(self):
        payload = agent._detect_requested_phrase("teach me the avroh of Yaman")
        assert payload["data"]["phrase_type"] == "avroh"

    def test_taan_keyword_wins_over_a_bare_aroh_mention(self):
        # "complex" should win out over "aroh" per the checked-in-this-order comment
        payload = agent._detect_requested_phrase("teach me a complex aroh pattern for Yaman")
        assert payload["data"]["phrase_type"] == "taan"

    def test_is_case_insensitive_about_the_raga_name(self):
        payload = agent._detect_requested_phrase("teach me yaman")
        assert payload["data"]["raga"] == "Yaman"

    def test_does_not_match_a_raga_name_as_a_substring_of_another_word(self):
        # "Yamana" should not trigger a match on "Yaman" via \b boundaries
        assert agent._detect_requested_phrase("teach me about Yamanakin please") is None


class TestLooksMalformed:
    def test_false_for_plain_text(self):
        assert agent._looks_malformed("Let's practice Yaman's pakad: Ni Re Ga Re Sa.") is False

    def test_false_for_empty_text(self):
        assert agent._looks_malformed("") is False

    def test_true_for_a_backslash_command(self):
        assert agent._looks_malformed("The note is \\textbf{Sa}") is True

    def test_true_for_curly_braces(self):
        assert agent._looks_malformed("Sing {Sa Re Ga}") is True

    def test_true_for_a_leaked_tool_call_pattern(self):
        assert agent._looks_malformed('{"name": "get_phrase", "parameters": {"raga_name": "Yaman"}}') is True


class TestExtractLeakedToolCall:
    def test_extracts_name_and_parsed_arguments(self):
        text = 'Sure! {"name": "get_phrase", "parameters": {"raga_name": "Yaman", "phrase_type": "pakad"}}'
        result = agent._extract_leaked_tool_call(text)
        assert result == ("get_phrase", {"raga_name": "Yaman", "phrase_type": "pakad"})

    def test_returns_none_when_no_tool_call_pattern_is_present(self):
        assert agent._extract_leaked_tool_call("just a normal reply") is None

    def test_returns_none_when_the_parameters_are_not_valid_json(self):
        text = '{"name": "get_phrase", "parameters": {not valid json}}'
        assert agent._extract_leaked_tool_call(text) is None


class TestMessageToDict:
    def test_converts_a_plain_message(self):
        msg = FakeMessage(role="assistant", content="hello")
        assert agent._message_to_dict(msg) == {"role": "assistant", "content": "hello"}

    def test_defaults_none_content_to_empty_string(self):
        msg = FakeMessage(role="assistant", content=None)
        assert agent._message_to_dict(msg)["content"] == ""

    def test_includes_tool_calls_when_present(self):
        msg = FakeMessage(role="assistant", content="", tool_calls=[FakeToolCall("list_ragas", {})])
        result = agent._message_to_dict(msg)
        assert result["tool_calls"] == [{"function": {"name": "list_ragas", "arguments": {}}}]

    def test_omits_tool_calls_key_when_there_are_none(self):
        msg = FakeMessage(role="assistant", content="hi")
        assert "tool_calls" not in agent._message_to_dict(msg)


class TestRunTurn:
    def test_a_plain_reply_with_no_tool_calls_is_returned_as_is(self, monkeypatch):
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: fake_response(FakeMessage(content="Namaste!")))
        reply, side_payload, new_messages, tool_log = agent.run_turn("s1", [], "hello")
        assert reply == "Namaste!"
        assert tool_log == []
        assert new_messages[0] == {"role": "user", "content": "hello"}
        assert new_messages[-1] == {"role": "assistant", "content": "Namaste!"}

    def test_dispatches_a_real_tool_call_and_continues_the_loop(self, monkeypatch):
        calls = [
            fake_response(FakeMessage(tool_calls=[FakeToolCall("list_ragas", {})])),
            fake_response(FakeMessage(content="Here are the ragas.")),
        ]
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: calls.pop(0))
        monkeypatch.setattr(agent, "dispatch", lambda name, args, session_id: ('{"ragas": []}', None))
        reply, side_payload, new_messages, tool_log = agent.run_turn("s1", [], "list the ragas")
        assert reply == "Here are the ragas."
        assert tool_log == [{"name": "list_ragas", "args": {}}]

    def test_a_tool_calls_side_payload_overrides_the_deterministic_fallback(self, monkeypatch):
        calls = [
            fake_response(FakeMessage(tool_calls=[FakeToolCall("get_phrase", {"raga_name": "Bhupali", "phrase_type": "aroh"})])),
            fake_response(FakeMessage(content="Here's Bhupali's aroh.")),
        ]
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: calls.pop(0))
        tool_payload = {"kind": "exercise", "data": {"raga": "Bhupali", "phrase_type": "aroh"}}
        monkeypatch.setattr(agent, "dispatch", lambda name, args, session_id: ("ok", tool_payload))
        # "teach me Yaman" would normally trigger the deterministic pakad fallback for Yaman
        reply, side_payload, new_messages, tool_log = agent.run_turn("s1", [], "teach me Yaman")
        assert side_payload == tool_payload

    def test_recovers_a_leaked_tool_call_written_as_plain_text(self, monkeypatch):
        leaked_text = '{"name": "list_taals", "parameters": {}}'
        calls = [
            fake_response(FakeMessage(content=leaked_text)),
            fake_response(FakeMessage(content="Here are the taals.")),
        ]
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: calls.pop(0))
        monkeypatch.setattr(agent, "dispatch", lambda name, args, session_id: ('{"taals": []}', None))
        reply, side_payload, new_messages, tool_log = agent.run_turn("s1", [], "what taals are there")
        assert reply == "Here are the taals."
        assert tool_log == [{"name": "list_taals", "args": {}}]

    def test_retries_once_on_a_malformed_reply_and_uses_the_clean_retry(self, monkeypatch):
        calls = [
            fake_response(FakeMessage(content="The note is \\textbf{Sa}")),
            fake_response(FakeMessage(content="The note is Sa.")),
        ]
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: calls.pop(0))
        reply, side_payload, new_messages, tool_log = agent.run_turn("s1", [], "what note is this")
        assert reply == "The note is Sa."

    def test_strips_offending_syntax_when_the_retry_also_fails(self, monkeypatch):
        calls = [
            fake_response(FakeMessage(content="The note is \\textbf{Sa}")),
            fake_response(FakeMessage(content="Still {broken} \\bad")),
        ]
        monkeypatch.setattr(agent, "llm_chat", lambda **kw: calls.pop(0))
        reply, side_payload, new_messages, tool_log = agent.run_turn("s1", [], "what note is this")
        assert "\\" not in reply
        assert "{" not in reply and "}" not in reply

    def test_falls_back_to_a_generic_reply_after_max_tool_iterations(self, monkeypatch):
        # the model keeps calling tools forever and never gives a plain reply
        monkeypatch.setattr(
            agent, "llm_chat", lambda **kw: fake_response(FakeMessage(tool_calls=[FakeToolCall("list_ragas", {})]))
        )
        monkeypatch.setattr(agent, "dispatch", lambda name, args, session_id: ("ok", None))
        reply, side_payload, new_messages, tool_log = agent.run_turn("s1", [], "hello")
        assert "tangled up" in reply
        assert len(tool_log) == agent.MAX_TOOL_ITERATIONS

    def test_includes_the_learners_goals_in_the_system_prompt_when_given(self, monkeypatch):
        captured = {}

        def fake_chat(**kw):
            captured["system"] = kw["messages"][0]["content"]
            return fake_response(FakeMessage(content="ok"))

        monkeypatch.setattr(agent, "llm_chat", fake_chat)
        agent.run_turn("s1", [], "hello", goals="learn Yaman")
        assert "learn Yaman" in captured["system"]

    def test_omits_any_goals_clause_when_none_given(self, monkeypatch):
        captured = {}

        def fake_chat(**kw):
            captured["system"] = kw["messages"][0]["content"]
            return fake_response(FakeMessage(content="ok"))

        monkeypatch.setattr(agent, "llm_chat", fake_chat)
        agent.run_turn("s1", [], "hello")
        assert "goals/preferences" not in captured["system"]

    def test_includes_prior_history_in_the_messages_sent_to_the_model(self, monkeypatch):
        captured = {}
        history = [{"role": "user", "content": "earlier message"}, {"role": "assistant", "content": "earlier reply"}]

        def fake_chat(**kw):
            captured["messages"] = kw["messages"]
            return fake_response(FakeMessage(content="ok"))

        monkeypatch.setattr(agent, "llm_chat", fake_chat)
        agent.run_turn("s1", history, "new message")
        assert captured["messages"][1:3] == history
