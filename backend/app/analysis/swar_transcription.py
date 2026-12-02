"""Heuristic swar transcription: converts a pitch track + tonic into discrete
swar note events, while keeping the continuous cents-from-Sa contour alongside.

This is a DSP/rule-based segmenter, NOT a trained classifier. It:
  - converts f0(t) to cents relative to the detected Sa
  - segments the contour into runs where pitch stays near one swar position
    for long enough to be "stable" (a sung/played note), vs. frames that are
    in transit between swars (glide / meend) which are reported as contour
    only, not forced into a discrete label
  - flags runs with high intra-run pitch variance as ornamented (gamak/andolan
    candidates) rather than silently averaging them away

Octave is reported using Hindustani saptak naming (ati-mandra..ati-taar).
"""

from dataclasses import dataclass, field

import numpy as np

from app.analysis.music_theory import nearest_swar, octave_label
from app.audio.pitch_detection import PitchTrack, hz_to_cents
from app.utils.logging import get_logger

logger = get_logger(__name__)

MIN_NOTE_DURATION_S = 0.05          # shorter runs are treated as transients/noise
STABILITY_WINDOW_CENTS = 40.0       # max deviation to still count as "same swar"
MIN_STABLE_FRAMES_FOR_NOTE = 2
ANDOLAN_STD_THRESHOLD_CENTS = 18.0  # intra-note std above this -> ornamented


@dataclass
class SwarEvent:
    swar: str
    sargam: str
    octave_label: str
    octave: int
    start_time: float
    end_time: float
    duration: float
    mean_hz: float
    cents_from_sa: float
    deviation_cents: float
    confidence: float
    stability: str  # "stable" | "ornamented"


@dataclass
class ContourPoint:
    time: float
    cents_from_sa: float | None
    hz: float | None


@dataclass
class TranscriptionResult:
    tonic_hz: float
    events: list[SwarEvent] = field(default_factory=list)
    contour: list[ContourPoint] = field(default_factory=list)


def transcribe_swars(pitch_track: PitchTrack, tonic_hz: float) -> TranscriptionResult:
    if tonic_hz <= 0:
        raise ValueError("A positive tonic frequency is required for swar transcription")

    cents = hz_to_cents(pitch_track.f0_hz, tonic_hz)
    times = pitch_track.times
    voiced = pitch_track.voiced_flag & np.isfinite(cents)

    contour = [
        ContourPoint(
            time=round(float(t), 4),
            cents_from_sa=round(float(c), 2) if v else None,
            hz=round(float(f), 3) if v else None,
        )
        for t, c, f, v in zip(times, cents, pitch_track.f0_hz, voiced)
    ]

    events: list[SwarEvent] = []
    n = len(times)
    i = 0
    while i < n:
        if not voiced[i]:
            i += 1
            continue
        j = i + 1
        run_cents = [cents[i]]
        while j < n and voiced[j] and abs(cents[j] - run_cents[0]) < STABILITY_WINDOW_CENTS * 2:
            # allow the running mean to drift slightly to tolerate natural wobble
            if abs(cents[j] - float(np.mean(run_cents))) > STABILITY_WINDOW_CENTS:
                break
            run_cents.append(cents[j])
            j += 1

        if (j - i) >= MIN_STABLE_FRAMES_FOR_NOTE and (times[j - 1] - times[i]) >= MIN_NOTE_DURATION_S:
            mean_cents = float(np.mean(run_cents))
            std_cents = float(np.std(run_cents))
            swar, octave, deviation = nearest_swar(mean_cents)
            mean_hz = tonic_hz * (2 ** (mean_cents / 1200.0))
            confidence = max(0.1, min(1.0, 1.0 - (std_cents / (STABILITY_WINDOW_CENTS * 2))))
            events.append(
                SwarEvent(
                    swar=swar.display,
                    sargam=swar.sargam,
                    octave_label=octave_label(octave),
                    octave=octave,
                    start_time=round(float(times[i]), 4),
                    end_time=round(float(times[j - 1]), 4),
                    duration=round(float(times[j - 1] - times[i]), 4),
                    mean_hz=round(mean_hz, 2),
                    cents_from_sa=round(mean_cents, 2),
                    deviation_cents=round(deviation, 1),
                    confidence=round(confidence, 3),
                    stability="ornamented" if std_cents > ANDOLAN_STD_THRESHOLD_CENTS else "stable",
                )
            )
            i = j
        else:
            i += 1

    logger.info("Swar transcription: %d discrete events from %d frames", len(events), n)
    return TranscriptionResult(tonic_hz=tonic_hz, events=events, contour=contour)


def swar_distribution(events: list[SwarEvent]) -> dict[str, float]:
    """Total sounded duration per swar, for the distribution chart."""
    dist: dict[str, float] = {}
    for e in events:
        dist[e.swar] = dist.get(e.swar, 0.0) + e.duration
    return {k: round(v, 3) for k, v in sorted(dist.items(), key=lambda kv: -kv[1])}
