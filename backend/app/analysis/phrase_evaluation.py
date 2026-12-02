"""Heuristic comparison of a sung attempt against a target raga phrase.

This is sequence alignment on the already-transcribed swars (see
swar_transcription.py), not a trained singing-evaluation model — it can be
fooled by octave confusion, bad pitch tracking on a noisy recording, or a
tonic that doesn't match what was actually sung. Both the score and the
feedback text should always be read as "how well the sequence of swars
lines up," nothing more precise than that.
"""

from dataclasses import dataclass, field
from difflib import SequenceMatcher

from app.analysis.raga_phrases import PhraseNote, SARGAM_TO_DISPLAY
from app.analysis.swar_transcription import SwarEvent

MIN_EVENT_DURATION_S = 0.12  # ignore very brief, likely-transient swar events


@dataclass
class PhraseEvaluation:
    score: float
    target_sargam: list[str]
    sung_sargam: list[str]
    missing: list[str] = field(default_factory=list)
    extra: list[str] = field(default_factory=list)
    feedback: str = ""
    method: str = (
        "Sequence alignment between the target phrase and your transcribed swars — "
        "a heuristic comparison, not a trained singing judge."
    )


def _collapse_consecutive(sargams: list[str]) -> list[str]:
    out: list[str] = []
    for s in sargams:
        if not out or out[-1] != s:
            out.append(s)
    return out


def _feedback_for(score: float) -> str:
    if score >= 0.85:
        return "Well sung — that phrase lines up closely with the target."
    if score >= 0.5:
        return "Partway there — some swars are missing or out of place."
    return "Not quite this phrase yet. Listen to the reference again and try a shorter stretch of it."


def evaluate_attempt(target: list[PhraseNote], sung_events: list[SwarEvent]) -> PhraseEvaluation:
    target_sargam = [n.sargam for n in target]

    usable_events = [e for e in sung_events if e.duration >= MIN_EVENT_DURATION_S]
    sung_sargam = _collapse_consecutive([e.sargam for e in usable_events])

    matcher = SequenceMatcher(None, target_sargam, sung_sargam)
    matched_target_idx: set[int] = set()
    matched_sung_idx: set[int] = set()
    for block in matcher.get_matching_blocks():
        for k in range(block.size):
            matched_target_idx.add(block.a + k)
            matched_sung_idx.add(block.b + k)

    score = len(matched_target_idx) / len(target_sargam) if target_sargam else 0.0

    missing = [SARGAM_TO_DISPLAY.get(target_sargam[i], target_sargam[i]) for i in range(len(target_sargam)) if i not in matched_target_idx]
    extra = [SARGAM_TO_DISPLAY.get(s, s) for i, s in enumerate(sung_sargam) if i not in matched_sung_idx]

    return PhraseEvaluation(
        score=round(score, 3),
        target_sargam=target_sargam,
        sung_sargam=sung_sargam,
        missing=missing,
        extra=extra,
        feedback=_feedback_for(score),
    )
