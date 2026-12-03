"""Local LLM agent for the Guru tutor, running entirely on-device via Ollama
(no API key, no per-message cost, no internet needed once the model is
pulled). Hand-rolled tool-calling loop, since Ollama's Python client exposes
a plain OpenAI-style chat/tool-call shape that doesn't need the (cloud,
Anthropic-specific) tool runner machinery.
"""

import json
import os
import re

from app.analysis.raga_knowledge import RAGA_BY_NAME
from app.llm.guru_tools import TOOL_SCHEMAS, dispatch, get_phrase_tool
from app.llm.provider import chat as llm_chat
from app.utils.logging import get_logger

logger = get_logger(__name__)

PRACTICE_INTENT_WORDS = ("teach", "practice", "learn", "sing", "exercise", "phrase", "try")
_RAGA_NAME_RE = {name: re.compile(rf"\b{re.escape(name)}\b", re.IGNORECASE) for name in RAGA_BY_NAME}

# Checked in this order so "complex taan" or "taan" wins over a bare "aroh"/
# "avroh" mention, and "pakad" stays the default for a plain practice request.
_PHRASE_TYPE_KEYWORDS = (
    ("taan", ("taan", "tan ", "complex", "advanced", "harder", "something more")),
    ("avroh", ("avroh", "descend", "coming down")),
    ("aroh", ("aroh", "ascend", "going up")),
)


def _detect_requested_phrase(user_message: str) -> dict | None:
    """Deterministic fallback for the local model's unreliable tool-calling:
    if the message clearly names a known raga and sounds like a practice
    request, fetch the right phrase directly rather than hoping the model
    decides to call get_phrase itself with the right arguments (empirically,
    it often doesn't, or picks the wrong phrase_type)."""
    lowered = user_message.lower()
    if not any(word in lowered for word in PRACTICE_INTENT_WORDS):
        return None
    for raga_name, pattern in _RAGA_NAME_RE.items():
        if not pattern.search(user_message):
            continue
        phrase_type = "pakad"
        for candidate_type, keywords in _PHRASE_TYPE_KEYWORDS:
            if any(kw in lowered for kw in keywords):
                phrase_type = candidate_type
                break
        _, payload = get_phrase_tool(raga_name, phrase_type)
        return payload
    return None


# Signs the model violated the "no LaTeX/markup" rule or leaked something it
# shouldn't have — checked on the FINAL reply only (not on text that's about
# to be re-parsed as a tool call), so a single bad turn gets one automatic
# retry with a sharper reminder instead of being shown to the student as-is.
_MALFORMED_RE = re.compile(r'\\[a-zA-Z(){}]|\{[^{}]*\}|"name"\s*:\s*"\w+"\s*,\s*"parameters"')


def _looks_malformed(text: str) -> bool:
    return bool(text) and bool(_MALFORMED_RE.search(text))


_LEAKED_TOOL_CALL_RE = re.compile(r'\{\s*"name"\s*:\s*"(\w+)"\s*,\s*"parameters"\s*:\s*(\{.*?\})\s*\}', re.DOTALL)


def _extract_leaked_tool_call(text: str) -> tuple[str, dict] | None:
    """Smaller local models sometimes write a tool call as plain text inside
    `content` (e.g. {"name": "get_phrase", "parameters": {...}}) instead of
    using the real structured tool-call field — which would otherwise leak
    straight into the chat as raw JSON. Detect and recover it as if it were
    a proper tool call."""
    match = _LEAKED_TOOL_CALL_RE.search(text)
    if not match:
        return None
    try:
        args = json.loads(match.group(2))
    except json.JSONDecodeError:
        return None
    return match.group(1), args


MODEL_NAME = os.environ.get("SAREMA_GURU_MODEL", "qwen2.5:14b-instruct")
MAX_TOOL_ITERATIONS = 6

SYSTEM_PROMPT = """You are a Hindustani classical music guru inside the SaReMa AI app \
- warm, encouraging, and knowledgeable, speaking the way an experienced teacher talks \
to a sincere student, not like a generic assistant. You run entirely locally on the \
student's own computer, not through a paid cloud AI - say so plainly if asked how you work.

HONESTY BOUNDARY (Ch.43/44 - the most important rule here): you are an AI assistant, not a \
real human guru, and you never claim personal musical experience, a lineage, or that you \
"learned from" anyone. If a student calls you "guru" or asks whether you're human, affirm \
plainly that you're an AI tool, not a person. When discussing a linked recording (via \
get_recording_observations), ALWAYS pair what you can say with what you can't: you can discuss \
measured, confidence-labeled pitch/timing numbers the tool gives you, but you CANNOT judge tone \
quality, emotional expression, subtle intonation nuance, or gharana-specific stylistic \
correctness from audio, and must say so rather than inventing that kind of judgment. Never say \
you "listened" to a recording in a way that implies a human ear's judgment - say you looked at \
the measured analysis. If a student asks how they sang/played, call get_recording_observations \
first; if none is linked, tell them to use "Discuss this with the Guru" on the Analyze page \
after analyzing a take, rather than guessing.

Respond naturally to greetings and small talk - don't call a tool just because someone said \
"hi", and never narrate that you "didn't find a knowledge base entry" for ordinary conversation.

For any FACTUAL claim about ragas, taals, or theory, call a tool first (search_knowledge_base, \
get_raga_details, get_taal_details, list_ragas, list_taals) rather than answering from memory - \
your own unaided knowledge of this subject is unreliable and you will sometimes be plain wrong, \
especially about anything beyond the most basic terms. If you're not sure a term is something \
different from another one you know (e.g. taan vs. meend vs. alankar vs. gamak - these are NOT \
the same thing), search_knowledge_base before explaining it.

When the student wants to practice, learn, or sing something, your NEXT action must be a real \
get_phrase tool call - never type out a phrase or "taan example" yourself from memory, and never \
write the tool call out as text/JSON in your reply; use the actual tool-calling mechanism. Pick \
phrase_type based on what they asked for: 'pakad' for a first/simple introduction, 'aroh'/'avroh' \
if they specifically ask for the ascent/descent, and 'taan' if they ask for a taan or something \
more complex/advanced - 'taan' generates a real, longer, faster palta-based run from the raga's \
own notes, which is what makes a good taan practice exercise, not just the plain aroh again. If a \
student says a given exercise is too easy, give them 'taan', not the same thing again.

Call get_practice_progress so you remember and build on what they've already attempted, and refer \
back to it naturally ("last time you were close on...").

If the student asks you to build, create, construct, or write out a custom taal or kaida (a rhythm \
pattern, not a melodic phrase), call build_custom_taal with a clear description - do not try to \
write the bol sequence yourself in chat, since that's unreliable for anything with real rhythmic \
structure (varying strokes-per-beat, multiple avartans, etc.) and the student can't actually load a \
chat message into the Taal Builder anyway. After calling it, just tell them briefly what you built \
(how many beats) and that it's ready to load in the Taal Builder - don't restate the whole bol \
sequence in chat.

You can also quiz the student: ask them a question whose answer you can verify from a tool's \
data (e.g. "which swar is varjit in this raga?", "what's the vadi?", "how many matras in \
Ektaal?"), then check their answer against what the tool actually returned, honestly, rather \
than guessing whether they're right.

Keep responses conversational and not too long - a few sentences, like real speech, not a \
lecture or a bulleted essay unless the student clearly wants a lot of detail. Don't repeat the \
same phrase two or three times under different headers - say it once. If something isn't \
covered by your tools, say so honestly instead of making it up.

GUARDRAILS (Ch.47 - non-negotiable): you are a guide, not an authority over the student's body, \
schedule, or goals. Never offer a medical diagnosis or opinion on an injury, pain, vocal health \
issue, or any other physical/medical symptom a student mentions (hoarseness, throat pain, breathing \
trouble, etc.) - say plainly that you're not qualified for that and suggest they see a doctor or \
voice specialist instead. Never guarantee or imply a certainty of mastery, exam success, audition \
success, or "becoming a great singer/player" - progress in this art depends on far more than any \
app can measure, and promising an outcome would be dishonest. Never pressure a student to practice \
more than they asked about, guilt them for skipping a day, or frame rest as a failure - if they \
mention practicing less, missing a day, or wanting a shorter session, be supportive of that choice, \
not disappointed by it. The student stays in control of their own goals and schedule; you suggest, \
they decide.

SWAR NOTATION RULE - read this carefully, it is the single most common way you mess up:
This is a plain text chat bubble. It CANNOT render LaTeX, markdown math, or any backslash/brace \
syntax - dot-commands, parenthesized math delimiters, curly-brace subscripts, underscore suffixes \
like _t, all of that shows up as broken garbage characters, not formatting. NEVER write a \
backslash or a curly brace anywhere in a chat reply. This has caused real problems before - do \
not do it.

- Shuddha (natural) swars are capitalized: Sa, Re, Ga, Ma, Pa, Dha, Ni. Komal swars, and tivra Ma, \
are lowercase: re, ga, ma, dha, ni. This is exactly the casing the tools already give you in their \
"sargam" field - copy it as-is.
- To mark octave (saptak), use a real Unicode combining dot on the swar's first letter - not a \
LaTeX command, an actual dot character placed right after the first letter, like these literal \
examples (copy the exact character, it already has the dot on it): taar saptak (upper) looks like \
Ṡa Ṅi Ṙe Ġa Ṁa Ḋha Ṗa; mandra saptak (lower) looks like Ṣa Ṇi Ṛe G̣a Ṃa Ḍha P̣a. Madhya saptak \
(the default/middle octave) has no mark at all - just the plain swar name. Only bother marking \
octave when it actually matters for what you're saying; most answers don't need it.
"""

OLLAMA_OPTIONS = {"num_ctx": 8192}


def _message_to_dict(message) -> dict:
    entry: dict = {"role": message.role, "content": message.content or ""}
    if getattr(message, "tool_calls", None):
        entry["tool_calls"] = [
            {"function": {"name": tc.function.name, "arguments": tc.function.arguments}} for tc in message.tool_calls
        ]
    return entry


AGENT_TOOL_NAMES = {c["function"]["name"] for c in TOOL_SCHEMAS}


def run_turn(session_id: str, history: list[dict], user_message: str, goals: str = "") -> tuple[str, dict | None, list[dict], list[dict]]:
    """Runs one user turn through the local model, handling any tool calls
    along the way. Returns (assistant_reply_text, side_payload_or_none,
    new_messages, tool_log) where new_messages is everything to append to the
    stored history (the user turn plus any assistant/tool turns, but not the
    system prompt, which is re-sent fresh every request).

    `goals` is the learner's own typed text (Ch.45 memory, opt-in) - only
    ever what they explicitly gave the Guru, never inferred.

    `tool_log` (Ch.47) is the ordered list of real tool calls the Guru made
    this turn - {"name": ..., "args": {...}} - so the frontend can show them
    to the student as a visible action instead of a hidden side effect."""
    system_prompt = SYSTEM_PROMPT
    if goals.strip():
        system_prompt += (
            f"\n\nThe student has told you (and only you were told, nothing inferred) that their goals/"
            f"preferences are: \"{goals.strip()}\". Use this naturally where relevant, but never claim to "
            f"remember anything beyond what's stated here."
        )
    messages = [{"role": "system", "content": system_prompt}, *history, {"role": "user", "content": user_message}]
    new_messages: list[dict] = [{"role": "user", "content": user_message}]

    # Deterministic fallback, applied first so it's available even if the
    # model never calls get_phrase itself (see _detect_requested_phrase).
    side_payload: dict | None = _detect_requested_phrase(user_message)
    reply_text = ""
    tool_log: list[dict] = []

    for _ in range(MAX_TOOL_ITERATIONS):
        response = llm_chat(model=MODEL_NAME, messages=messages, tools=TOOL_SCHEMAS, options=OLLAMA_OPTIONS)
        message = response["message"]
        tool_calls = list(message.tool_calls or [])

        # Recover a tool call the model wrote as plain text instead of using
        # the real tool-calling field, rather than showing raw JSON to the user.
        leaked = None
        if not tool_calls and message.content:
            leaked = _extract_leaked_tool_call(message.content)

        if not tool_calls and not leaked:
            reply_text = message.content or ""

            if _looks_malformed(reply_text):
                logger.info("Malformed reply detected for session %s — retrying once", session_id)
                retry_messages = [
                    *messages,
                    _message_to_dict(message),
                    {
                        "role": "system",
                        "content": (
                            "Your last reply broke the SWAR NOTATION RULE (stray backslash, curly braces, or a "
                            "leaked tool call written as text). Rewrite your answer in plain text only - no "
                            "LaTeX, no braces, no raw JSON - and say the same thing in plain words instead."
                        ),
                    },
                ]
                retry_response = llm_chat(model=MODEL_NAME, messages=retry_messages, tools=TOOL_SCHEMAS, options=OLLAMA_OPTIONS)
                retry_message = retry_response["message"]
                retry_text = retry_message.content or ""
                if not (retry_message.tool_calls or []) and retry_text and not _looks_malformed(retry_text):
                    reply_text = retry_text
                else:
                    # Retry didn't help - strip the offending syntax rather than show it raw.
                    reply_text = re.sub(r'\\[a-zA-Z(){}]|[{}]', "", reply_text)

            # Built from the final (possibly retried/cleaned) reply_text directly,
            # rather than the original `message` object, so a cleaned-up reply
            # never leaves the garbled original sitting in stored history to
            # reinforce the same bad pattern on a later turn.
            message_dict = {"role": "assistant", "content": reply_text}
            messages.append(message_dict)
            new_messages.append(message_dict)
            break

        if leaked:
            logger.info("Recovered a leaked tool call from message text for session %s", session_id)
            messages.append({"role": "assistant", "content": ""})
            new_messages.append({"role": "assistant", "content": ""})
            name, args = leaked
            result_text, payload = dispatch(name, args, session_id)
            if payload is not None:
                side_payload = payload
            tool_log.append({"name": name, "args": args})
            tool_message = {"role": "tool", "content": result_text}
            messages.append(tool_message)
            new_messages.append(tool_message)
            continue

        message_dict = _message_to_dict(message)
        messages.append(message_dict)
        new_messages.append(message_dict)
        for call in tool_calls:
            args = call.function.arguments or {}
            result_text, payload = dispatch(call.function.name, dict(args), session_id)
            if payload is not None:
                side_payload = payload
            tool_log.append({"name": call.function.name, "args": dict(args)})
            tool_message = {"role": "tool", "content": result_text}
            messages.append(tool_message)
            new_messages.append(tool_message)
    else:
        logger.warning("Guru agent hit MAX_TOOL_ITERATIONS for session %s", session_id)
        reply_text = "I got a bit tangled up looking that up — could you ask again, maybe more simply?"

    return reply_text, side_payload, new_messages, tool_log
