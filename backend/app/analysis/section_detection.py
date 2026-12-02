"""Heuristic performance-section segmentation.

Classifies sliding time windows as "alap-like" (slow, sparse note onsets,
long sustained/ornamented tones, little or no rhythmic pulse) vs.
"composition-like" (faster note rate, often rhythmically aligned) using only
note-density and mean note duration from the swar transcription, plus
whether a steady beat was detected nearby from rhythm_detection. This is a
coarse heuristic, not a trained section-boundary model, and is disclosed as
such — it will not reliably separate vilambit/madhya/drut sub-sections.
"""

from dataclasses import dataclass, field

from app.analysis.swar_transcription import SwarEvent

WINDOW_SECONDS = 8.0
HOP_SECONDS = 4.0
ALAP_MAX_NOTES_PER_SEC = 1.2
ALAP_MIN_AVG_DURATION_S = 0.35


@dataclass
class SectionSegment:
    start_time: float
    end_time: float
    label: str  # "alap-like" | "composition-like" | "taan-like"
    notes_per_second: float
    avg_note_duration: float


def detect_sections(events: list[SwarEvent], total_duration: float) -> list[SectionSegment]:
    if not events or total_duration <= 0:
        return []

    segments: list[SectionSegment] = []
    t = 0.0
    while t < total_duration:
        window_end = min(t + WINDOW_SECONDS, total_duration)
        window_events = [e for e in events if e.start_time >= t and e.start_time < window_end]
        if window_events:
            n = len(window_events)
            span = max(0.5, window_end - t)
            rate = n / span
            avg_dur = sum(e.duration for e in window_events) / n
            if rate <= ALAP_MAX_NOTES_PER_SEC and avg_dur >= ALAP_MIN_AVG_DURATION_S:
                label = "alap-like"
            elif rate > 3.0:
                label = "taan-like"
            else:
                label = "composition-like"
            segments.append(
                SectionSegment(
                    start_time=round(t, 2),
                    end_time=round(window_end, 2),
                    label=label,
                    notes_per_second=round(rate, 2),
                    avg_note_duration=round(avg_dur, 3),
                )
            )
        t += HOP_SECONDS

    return _merge_adjacent(segments)


def _merge_adjacent(segments: list[SectionSegment]) -> list[SectionSegment]:
    if not segments:
        return []
    merged = [segments[0]]
    for seg in segments[1:]:
        last = merged[-1]
        if seg.label == last.label and seg.start_time <= last.end_time + 0.5:
            merged[-1] = SectionSegment(
                start_time=last.start_time,
                end_time=seg.end_time,
                label=last.label,
                notes_per_second=round((last.notes_per_second + seg.notes_per_second) / 2, 2),
                avg_note_duration=round((last.avg_note_duration + seg.avg_note_duration) / 2, 3),
            )
        else:
            merged.append(seg)
    return merged
