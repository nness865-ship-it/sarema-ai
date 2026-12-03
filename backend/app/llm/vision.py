"""Image understanding for the Guru chat, via a small local vision model
(llava:7b through Ollama) separate from the main text/tool-calling model —
the main model (qwen2.5:14b-instruct) has no vision support, so an uploaded
image is described by the vision model first, and that description is fed
into the main conversational loop as plain text context. Same pattern as
feeding a measured pitch-evaluation score back into the conversation: a
specialized, deterministic step grounding the general-purpose chat model
rather than asking it to do something it can't.
"""

import os

from app.llm.provider import chat as llm_chat
from app.utils.logging import get_logger

logger = get_logger(__name__)

VISION_MODEL_NAME = os.environ.get("SAREMA_GURU_VISION_MODEL", "llava:7b")

DESCRIBE_PROMPT = (
    "Describe this image in the context of a Hindustani classical music lesson. "
    "If it shows musical notation/sargam/swar names, transcribe exactly what notes or "
    "text you can read. If it shows an instrument, hand position, or sheet music, "
    "describe that specifically. Be concrete and factual — don't guess at details you can't "
    "actually see."
)


def describe_image(image_path: str, user_question: str = "") -> str:
    prompt = DESCRIBE_PROMPT
    if user_question.strip():
        prompt += f"\n\nThe student also asked: {user_question.strip()}"
    try:
        response = llm_chat(
            model=VISION_MODEL_NAME,
            messages=[{"role": "user", "content": prompt, "images": [image_path]}],
            # Unload immediately after this call. The main chat model
            # (qwen2.5:14b-instruct) runs right after this in the same
            # request and the two together are a tight fit on a 16GB
            # machine — keeping both resident risks swap thrashing that can
            # freeze the whole backend (seen in practice), so only one large
            # model stays loaded at a time.
            keep_alive=0,
        )
        return response["message"].content or "(the vision model returned no description)"
    except Exception as exc:
        logger.error("Vision model call failed: %s", exc)
        raise
