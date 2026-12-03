"""Ch.63: the one seam between this app and whichever LLM runtime backs the
Guru, the bandish resetter, the taal builder, the lyric assistant, and
vision/image understanding. Every one of those modules calls chat() here
instead of importing the `ollama` package directly, so swapping the
runtime later (a different local model server, or a hosted API) means
changing this one file, not five call sites scattered across the codebase.

SAREMA_LLM_PROVIDER selects which runtime is active. "ollama" (the
default) is the only one implemented today — this app has no cloud AI
provider wired in anywhere (see Ch.56's data-processing disclosure).
"""

import os
from typing import Any, Optional

import ollama

LLM_PROVIDER = os.environ.get("SAREMA_LLM_PROVIDER", "ollama")


def chat(
    model: str,
    messages: list[dict],
    tools: Optional[list[dict]] = None,
    format: Optional[Any] = None,
    options: Optional[dict] = None,
):
    if LLM_PROVIDER != "ollama":
        raise RuntimeError(
            f"Unsupported SAREMA_LLM_PROVIDER '{LLM_PROVIDER}' — only 'ollama' is implemented. "
            "Add a branch here for a new provider rather than calling it from the agent modules directly."
        )
    kwargs: dict[str, Any] = {"model": model, "messages": messages}
    if tools is not None:
        kwargs["tools"] = tools
    if format is not None:
        kwargs["format"] = format
    if options is not None:
        kwargs["options"] = options
    return ollama.chat(**kwargs)
