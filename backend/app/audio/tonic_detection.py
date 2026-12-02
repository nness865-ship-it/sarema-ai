"""Tonic (Sa) detection using multiple sources of evidence.

A naive "most common pitch" detector is unreliable for Hindustani recordings:
tanpura harmonics, Pa/Ma drone strings, and octave doubling/halving can all
produce a histogram peak that is NOT Sa. This module instead:

  1. Builds a pitch-class histogram (folded to one octave) from voiced frames,
     weighted by pYIN confidence, so it reflects which *pitch class* the
     performance centers on regardless of octave.
  2. Scores each histogram peak by how strongly the drone's characteristic
     interval (a perfect fifth and/or perfect fourth above it) is also
     present — because a tanpura is tuned Sa-Pa-Sa or Sa-Ma-Sa, the true Sa's
     pitch class should have strong energy a fifth/fourth above it.
  3. Resolves octave ambiguity separately, by checking which octave of the
     winning pitch class actually carries the most energy in the real
     (unfolded) pitch track, constrained to a plausible vocal/instrumental
     register.

This remains a heuristic, not a trained model — it is explicitly exposed as
such, with confidence and alternative candidates, and the user can override it.
"""

from dataclasses import dataclass, field

import numpy as np
from scipy.signal import find_peaks

from app.audio.pitch_detection import PitchTrack
from app.utils.logging import get_logger

logger = get_logger(__name__)

N_BINS = 240  # 5-cent resolution across one octave (1200 cents)
BIN_WIDTH_CENTS = 1200.0 / N_BINS
SMOOTH_SIGMA_BINS = 2.0
FIFTH_WEIGHT = 0.6
FOURTH_WEIGHT = 0.35
# Plausible fundamental register for vocal/instrumental Hindustani performance
MIN_TONIC_HZ = 70.0
MAX_TONIC_HZ = 350.0


@dataclass
class TonicCandidate:
    frequency_hz: float
    pitch_class_cents: float
    score: float
    confidence: float


@dataclass
class TonicResult:
    detected_hz: float
    confidence: float
    candidates: list[TonicCandidate] = field(default_factory=list)
    method: str = "heuristic-multi-evidence"


def _gaussian_smooth(hist: np.ndarray, sigma_bins: float) -> np.ndarray:
    radius = int(3 * sigma_bins)
    x = np.arange(-radius, radius + 1)
    kernel = np.exp(-(x**2) / (2 * sigma_bins**2))
    kernel /= kernel.sum()
    # circular convolution since pitch class is periodic (mod 1200 cents)
    padded = np.concatenate([hist[-radius:], hist, hist[:radius]])
    smoothed = np.convolve(padded, kernel, mode="valid")
    return smoothed


def _pitch_class_histogram(f0_hz: np.ndarray, voiced_prob: np.ndarray) -> np.ndarray:
    valid = np.isfinite(f0_hz) & (f0_hz > 0)
    hist = np.zeros(N_BINS)
    if not np.any(valid):
        return hist
    f0 = f0_hz[valid]
    weights = np.nan_to_num(voiced_prob[valid], nan=0.5)
    # fold to a reference octave using log2(f0) mod 1, scaled to cents
    cents_mod = (1200.0 * np.log2(f0)) % 1200.0
    bins = np.floor(cents_mod / BIN_WIDTH_CENTS).astype(int) % N_BINS
    for b, w in zip(bins, weights):
        hist[b] += w
    return _gaussian_smooth(hist, SMOOTH_SIGMA_BINS)


def _interval_support(hist: np.ndarray, peak_bin: int, interval_cents: float) -> float:
    offset_bins = int(round(interval_cents / BIN_WIDTH_CENTS))
    idx = (peak_bin + offset_bins) % N_BINS
    window = hist[max(0, idx - 2): idx + 3] if idx >= 2 else np.concatenate([hist[idx - 2:], hist[: idx + 3]])
    return float(np.max(window)) if len(window) else 0.0


def _best_octave_hz(pitch_class_cents: float, f0_hz: np.ndarray, voiced_prob: np.ndarray) -> tuple[float, float]:
    """Given a winning pitch class, find which octave instance has the most
    weighted energy in the real pitch track, restricted to a plausible register."""
    valid = np.isfinite(f0_hz) & (f0_hz > 0)
    f0 = f0_hz[valid]
    weights = np.nan_to_num(voiced_prob[valid], nan=0.5)
    if len(f0) == 0:
        base_hz = 55.0 * (2 ** (pitch_class_cents / 1200.0))
        return base_hz, 0.0

    base_class_hz = 55.0 * (2 ** (pitch_class_cents / 1200.0))  # anchor near A1
    best_hz, best_mass = base_class_hz, -1.0
    k = 0
    candidate_hz = base_class_hz
    # search octaves k = -3..5 from the anchor for the plausible register
    for k in range(-3, 6):
        candidate_hz = base_class_hz * (2 ** k)
        if not (MIN_TONIC_HZ * 0.9 <= candidate_hz <= MAX_TONIC_HZ * 1.1):
            continue
        cents_diff = 1200.0 * np.log2(f0 / candidate_hz)
        near = np.abs(((cents_diff + 600) % 1200) - 600) < 50  # within half a semitone
        mass = float(np.sum(weights[near]))
        if mass > best_mass:
            best_mass = mass
            best_hz = candidate_hz
    total_weight = float(np.sum(weights)) or 1.0
    return best_hz, max(best_mass, 0.0) / total_weight


# Widest range a human singing voice's tonic could plausibly sit in (well
# below bass and above soprano), used only for octave-alternative candidates.
OCTAVE_ALT_MIN_HZ = 80.0
OCTAVE_ALT_MAX_HZ = 500.0


def _with_octave_alternatives(candidates: list[TonicCandidate]) -> list[TonicCandidate]:
    seen_hz = {round(c.frequency_hz, 1) for c in candidates}
    extended = list(candidates)
    for c in candidates:
        for factor in (2.0, 0.5):
            alt_hz = round(c.frequency_hz * factor, 2)
            if not (OCTAVE_ALT_MIN_HZ <= alt_hz <= OCTAVE_ALT_MAX_HZ):
                continue
            if round(alt_hz, 1) in seen_hz:
                continue
            seen_hz.add(round(alt_hz, 1))
            extended.append(
                TonicCandidate(
                    frequency_hz=alt_hz,
                    pitch_class_cents=c.pitch_class_cents,
                    score=round(c.score * 0.5, 4),
                    confidence=round(c.confidence * 0.5, 3),
                )
            )
    return extended


def detect_tonic(pitch_track: PitchTrack, top_n: int = 3) -> TonicResult:
    hist = _pitch_class_histogram(pitch_track.f0_hz, pitch_track.voiced_prob)
    if not np.any(hist):
        logger.warning("No voiced frames available for tonic detection")
        return TonicResult(detected_hz=0.0, confidence=0.0, candidates=[])

    hist_norm = hist / (hist.max() or 1.0)
    peak_bins, _ = find_peaks(np.concatenate([hist_norm, hist_norm[:5]]), distance=max(1, int(40 / BIN_WIDTH_CENTS)))
    peak_bins = [b % N_BINS for b in peak_bins]
    peak_bins = sorted(set(peak_bins), key=lambda b: -hist_norm[b])[:8]

    scored: list[TonicCandidate] = []
    for b in peak_bins:
        base_strength = hist_norm[b]
        fifth = _interval_support(hist_norm, b, 700.0)
        fourth = _interval_support(hist_norm, b, 500.0)
        score = base_strength * (1.0 + FIFTH_WEIGHT * fifth + FOURTH_WEIGHT * fourth)
        pitch_class_cents = b * BIN_WIDTH_CENTS
        hz, octave_mass = _best_octave_hz(pitch_class_cents, pitch_track.f0_hz, pitch_track.voiced_prob)
        scored.append(
            TonicCandidate(
                frequency_hz=round(hz, 2),
                pitch_class_cents=round(pitch_class_cents, 1),
                score=round(float(score * (0.5 + 0.5 * octave_mass)), 4),
                confidence=0.0,
            )
        )

    scored.sort(key=lambda c: -c.score)
    scored = scored[:top_n]
    if scored:
        total_score = sum(c.score for c in scored) or 1.0
        for c in scored:
            c.confidence = round(c.score / total_score, 3)

    if not scored:
        return TonicResult(detected_hz=0.0, confidence=0.0, candidates=[])

    # pYIN-style monophonic pitch trackers are octave-ambiguous, and so is this
    # heuristic by extension: the winning pitch *class* can be right while the
    # octave is wrong by a factor of two, which produces a physically
    # unsingable Sa (e.g. sub-contrabass range). Rather than silently trusting
    # the octave this scorer picked, offer each candidate's octave-up and
    # octave-down twin too, so a wrong octave has a one-click fix instead of
    # requiring the user to type an exact Hz value.
    scored = _with_octave_alternatives(scored)

    best = scored[0]
    logger.info("Tonic detected: %.2f Hz (confidence %.2f), %d candidates", best.frequency_hz, best.confidence, len(scored))
    return TonicResult(detected_hz=best.frequency_hz, confidence=best.confidence, candidates=scored)
