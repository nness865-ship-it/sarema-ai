"""Tonic (Sa) detection using multiple sources of evidence.

A naive "most common pitch" detector is unreliable for Hindustani recordings:
tanpura harmonics, Pa/Ma drone strings, and octave doubling/halving can all
produce a histogram peak that is NOT Sa. This module combines:

  1. DRONE evidence (when accompaniment audio is available). The tanpura is
     the most reliable witness to Sa: it sounds Sa for the whole recording.
     Its time-median spectrum suppresses the moving melody and keeps the
     drone; that spectrum is folded to one octave and matched against the
     harmonic pattern of a real tanpura on Sa — not just Sa itself, because
     jawari makes the 5th (Ga, -14c) and 7th (komal Ni, -31c) harmonics as
     loud as the fundamental. Validated on real tanpura recordings in every
     key (Sa-Pa and Sa-Ma tunings): correct Sa every time, ~1.25x ahead of Pa.
  2. VOCAL evidence: a pitch-class histogram (folded to one octave) of the
     singer's voiced frames, weighted by pYIN confidence and by nyas — long
     held notes and phrase-ending notes count extra, since Hindustani
     phrases rest on Sa (and Pa) far more than passing notes do. Each peak is
     also scored by how strongly a fifth/fourth above it is present.
  3. OCTAVE resolved from the singer's range, not from which octave of Sa is
     sung most: the right madhya Sa is the one that puts the bulk of the
     voice between mandra Pa and taar Pa. (Picking "most-sung octave" chose
     taar Sa for singers who spend time up there, mislabelling every swara
     one saptak low.)

This remains a heuristic, not a trained model — it is explicitly exposed as
such, with confidence and alternative candidates, and the user can override it.
"""

from dataclasses import dataclass, field
from typing import Optional

import numpy as np
from scipy.ndimage import median_filter
from scipy.signal import find_peaks, stft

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

# --- nyas (resting-note) weighting of the vocal histogram ---
NYAS_STABLE_CENTS = 35.0  # frames within this of a held note's start belong to it
NYAS_MIN_HOLD_S = 0.35  # a held note at least this long counts as nyas
NYAS_HOLD_WEIGHT = 2.0
PHRASE_END_GAP_S = 0.25  # silence after a note at least this long = phrase end
PHRASE_END_WEIGHT = 1.5

# --- drone (tanpura) evidence ---
DRONE_NPERSEG = 16384  # ~0.74s at 22.05kHz: ~1.3Hz bins, enough to separate low semitones
DRONE_MIN_HZ = 60.0
DRONE_MAX_HZ = 2500.0
DRONE_MIN_SECONDS = 3.0
# Cents offsets (folded) of what a tanpura on Sa produces: Sa, the 5th
# harmonic (just major third, Ga -14c), 7th (harmonic seventh, komal Ni -31c)
# and 9th (Re +4c), plus whichever second string it is tuned to.
SA_TEMPLATE = {0.0: 1.0, 386.3: 0.6, 968.8: 0.5, 203.9: 0.35}
SECOND_STRING_TEMPLATES = {
    "Pa": {702.0: 0.8},
    "Ma": {498.0: 0.8, 884.4: 0.3},
    "Ni": {1088.3: 0.8},
}
# Where the drone is read from. Gaps between sung phrases (and a tanpura-only
# intro) hold the drone with no voice in it — the cleanest evidence there is,
# and it rules out mistaking a voice for a drone: a voice-only recording is
# silent in its gaps. Every unvoiced stretch of at least MIN_GAP_S (minus a
# margin at each end for the voice's onset/decay) is cut out and the pieces
# are joined, so even short breaths between phrases add up.
MIN_GAP_S = 0.15
GAP_EDGE_TRIM_S = 0.04
GAP_CROSSFADE_S = 0.01
MIN_GAP_TOTAL_S = 1.2  # two analysis windows
# Gap audio quieter than this (relative RMS of the whole signal) is silence, not drone.
MIN_GAP_RELATIVE_RMS = 0.02
# Without enough gaps, a separated accompaniment stem is still usable: a low
# percentile over time keeps what sounds ~80% of the time (the drone) and
# drops the singer's bleed. The full mix is NOT used this way — there the
# voice itself would pass for a drone.
STEM_PERCENTILE = 20.0
# A drone profile whose best Sa isn't clearly ahead of the best pitch class
# at least 50 cents away is not trusted (no tanpura, or one buried in noise).
DRONE_MIN_MARGIN = 1.1
# With little gap audio, which strings happened to be ringing in those few
# moments can bias the profile (e.g. mostly Pa plucks), so demand more.
SHORT_GAP_S = 2.0
DRONE_MIN_MARGIN_SHORT = 1.2
DRONE_MIN_PEAKINESS = 3.0
# Share of the final score from the drone when it's trusted. Deliberately
# dominant: on real tanpura recordings the drone was right every time, while
# the voice is exactly what misleads (a singer lingering on Pa or Ma).
DRONE_WEIGHT = 0.75
# How far the drone may pull a vocal peak's exact position when refining it.
DRONE_REFINE_BINS = 5  # 25 cents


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


def _nyas_weights(pitch_track: PitchTrack) -> np.ndarray:
    """Per-frame multiplier: held notes and phrase-ending notes count extra.

    Walks the voiced frames into held-note runs (pitch staying within
    NYAS_STABLE_CENTS of where the run started). A run lasting at least
    NYAS_MIN_HOLD_S is a held note; one followed by a gap of at least
    PHRASE_END_GAP_S (or the end of the recording) ends a phrase.
    """
    f0 = pitch_track.f0_hz
    times = pitch_track.times
    n = len(f0)
    weights = np.ones(n)
    valid = np.isfinite(f0) & (f0 > 0) & pitch_track.voiced_flag
    if n < 2 or not np.any(valid):
        return weights
    dt = float(np.median(np.diff(times))) if n > 1 else 0.0
    with np.errstate(invalid="ignore", divide="ignore"):
        cents = 1200.0 * np.log2(f0)

    i = 0
    while i < n:
        if not valid[i]:
            i += 1
            continue
        j = i + 1
        while j < n and valid[j] and abs(cents[j] - cents[i]) <= NYAS_STABLE_CENTS:
            j += 1
        duration = (j - i) * dt
        w = 1.0
        if duration >= NYAS_MIN_HOLD_S:
            w *= NYAS_HOLD_WEIGHT
            # phrase end: followed by silence (or the end of the recording)
            k = j
            while k < n and not valid[k]:
                k += 1
            gap = (k - j) * dt
            if k == n or gap >= PHRASE_END_GAP_S:
                w *= PHRASE_END_WEIGHT
        weights[i:j] = w
        i = j
    return weights


def _pitch_class_histogram(f0_hz: np.ndarray, voiced_prob: np.ndarray, extra_weights: Optional[np.ndarray] = None) -> np.ndarray:
    valid = np.isfinite(f0_hz) & (f0_hz > 0)
    hist = np.zeros(N_BINS)
    if not np.any(valid):
        return hist
    f0 = f0_hz[valid]
    weights = np.nan_to_num(voiced_prob[valid], nan=0.5)
    if extra_weights is not None:
        weights = weights * extra_weights[valid]
    # fold to a reference octave using log2(f0) mod 1, scaled to cents
    cents_mod = (1200.0 * np.log2(f0)) % 1200.0
    bins = np.floor(cents_mod / BIN_WIDTH_CENTS).astype(int) % N_BINS
    np.add.at(hist, bins, weights)
    return _gaussian_smooth(hist, SMOOTH_SIGMA_BINS)


def _interval_support(hist: np.ndarray, peak_bin: int, interval_cents: float) -> float:
    offset_bins = int(round(interval_cents / BIN_WIDTH_CENTS))
    idx = (peak_bin + offset_bins) % N_BINS
    window = hist[np.arange(idx - 2, idx + 3) % N_BINS]
    return float(np.max(window))


def _vocal_score(hist_norm: np.ndarray, b: int) -> float:
    fifth = _interval_support(hist_norm, b, 700.0)
    fourth = _interval_support(hist_norm, b, 500.0)
    return float(hist_norm[b] * (1.0 + FIFTH_WEIGHT * fifth + FOURTH_WEIGHT * fourth))


# ---------------------------------------------------------------------------
# Drone (tanpura) evidence
# ---------------------------------------------------------------------------


def _gap_audio(y: np.ndarray, sr: int, pitch_track: Optional[PitchTrack]) -> Optional[np.ndarray]:
    """The audio from every gap where the singer is silent, joined end to end
    with short crossfades. None if there's too little of it."""
    if pitch_track is None or len(pitch_track.times) < 2:
        return None
    t = np.asarray(pitch_track.times, dtype=float)
    dt = float(np.median(np.diff(t)))
    voiced = np.asarray(pitch_track.voiced_flag, dtype=bool) & np.isfinite(pitch_track.f0_hz)
    gaps, i, n = [], 0, len(voiced)
    while i < n:
        if voiced[i]:
            i += 1
            continue
        j = i
        while j < n and not voiced[j]:
            j += 1
        # trim near the voice (its onset/decay/reverb); the recording's own
        # start and end need no trim
        start = t[i] + (GAP_EDGE_TRIM_S if i > 0 else 0.0)
        end = (t[j] if j < n else len(y) / sr) - (GAP_EDGE_TRIM_S if j < n else 0.0)
        if (j - i) * dt >= MIN_GAP_S and end > start:
            gaps.append((int(start * sr), min(len(y), int(end * sr))))
        i = j
    fade = max(1, int(GAP_CROSSFADE_S * sr))
    pieces = [np.asarray(y[a:b], dtype=float) for a, b in gaps if b - a > 2 * fade]
    if not pieces or sum(len(p) for p in pieces) < MIN_GAP_TOTAL_S * sr:
        return None
    ramp = np.linspace(0.0, 1.0, fade)
    out = pieces[0]
    for p in pieces[1:]:
        joined = out[-fade:] * ramp[::-1] + p[:fade] * ramp
        out = np.concatenate([out[:-fade], joined, p[fade:]])
    return out


def drone_pitch_class_profile(
    y: np.ndarray,
    sr: int,
    pitch_track: Optional[PitchTrack] = None,
    is_accompaniment_stem: bool = False,
) -> Optional[np.ndarray]:
    result = _drone_profile(y, sr, pitch_track, is_accompaniment_stem)
    return None if result is None else result[0]


def _drone_profile(
    y: np.ndarray,
    sr: int,
    pitch_track: Optional[PitchTrack],
    is_accompaniment_stem: bool,
) -> Optional[tuple[np.ndarray, float]]:
    """Folded (one-octave, 5-cent) profile of the steady spectral peaks.

    A separated accompaniment stem is read whole (a low percentile over time
    drops any vocal bleed). The full mix is read only in the gaps between
    sung phrases, so the voice can never pose as the drone. Each bin's height
    above its local spectral envelope is used rather than raw energy, so a
    pitch class counts by how clearly it rings, not by how loud that
    frequency region is. Returns None when there's no usable drone audio.
    """
    if y is None or len(y) < DRONE_MIN_SECONDS * sr:
        return None
    if is_accompaniment_stem:
        # Voice already removed: use all of it (low percentile drops bleed).
        source, percentile = np.asarray(y, dtype=float), STEM_PERCENTILE
        evidence_s = len(y) / sr
    else:
        gap = _gap_audio(y, sr, pitch_track)
        if gap is None:
            logger.info("Drone evidence: too few gaps between phrases to hear the drone alone")
            return None
        all_rms = float(np.sqrt(np.mean(np.square(y, dtype=float)))) or 1e-12
        if float(np.sqrt(np.mean(gap**2))) / all_rms < MIN_GAP_RELATIVE_RMS:
            logger.info("Drone evidence: the gaps between phrases are silent, no drone")
            return None
        source, percentile = gap, 50.0
        evidence_s = len(gap) / sr

    nperseg = min(DRONE_NPERSEG, len(source))
    f, _, z = stft(source, sr, nperseg=nperseg, noverlap=nperseg * 3 // 4, boundary=None, padded=False)
    if z.shape[1] < 1:
        return None
    med = np.percentile(np.abs(z), percentile, axis=1)
    envelope = median_filter(med, size=41, mode="nearest")
    peakiness = np.clip(med / (envelope + 1e-12) - 1.0, 0.0, None)

    band = (f >= DRONE_MIN_HZ) & (f <= DRONE_MAX_HZ)
    if not np.any(peakiness[band] > 0):
        return None
    cents_mod = (1200.0 * np.log2(f[band])) % 1200.0
    bins = np.floor(cents_mod / BIN_WIDTH_CENTS).astype(int) % N_BINS
    hist = np.bincount(bins, weights=peakiness[band], minlength=N_BINS).astype(float)
    hist = _gaussian_smooth(hist, SMOOTH_SIGMA_BINS)
    return hist / (hist.max() or 1.0), evidence_s


def _template_at(profile: np.ndarray, b: int, offset_cents: float) -> float:
    idx = int(round(b + offset_cents / BIN_WIDTH_CENTS)) % N_BINS
    return float(np.max(profile[np.arange(idx - 1, idx + 2) % N_BINS]))


def drone_tonic_scores(profile: np.ndarray) -> np.ndarray:
    """For every pitch class, how well a tanpura tuned with Sa there explains the profile."""
    scores = np.zeros(N_BINS)
    for b in range(N_BINS):
        base = sum(w * _template_at(profile, b, c) for c, w in SA_TEMPLATE.items())
        second = max(sum(w * _template_at(profile, b, c) for c, w in t.items()) for t in SECOND_STRING_TEMPLATES.values())
        scores[b] = base + second
    return scores


def _circular_distance(a: int, b: int) -> int:
    d = abs(a - b) % N_BINS
    return min(d, N_BINS - d)


def drone_evidence(
    y: Optional[np.ndarray],
    sr: Optional[int],
    pitch_track: Optional[PitchTrack] = None,
    is_accompaniment_stem: bool = False,
) -> Optional[np.ndarray]:
    """Normalised drone score per pitch class (best Sa = 1, typical = 0), or
    None if no trustworthy drone is present."""
    if y is None or sr is None:
        return None
    result = _drone_profile(y, sr, pitch_track, is_accompaniment_stem)
    if result is None:
        return None
    profile, evidence_s = result
    if profile.max() / (profile.mean() + 1e-9) < DRONE_MIN_PEAKINESS:
        logger.info("Drone evidence: profile too flat, not using it")
        return None
    scores = drone_tonic_scores(profile)
    best = int(np.argmax(scores))
    rival = max(s for b, s in enumerate(scores) if _circular_distance(b, best) >= 10)
    margin = scores[best] / (rival or 1e-9)
    required = DRONE_MIN_MARGIN_SHORT if evidence_s < SHORT_GAP_S else DRONE_MIN_MARGIN
    if margin < required:
        logger.info("Drone evidence: best Sa only %.2fx ahead of rival, not using it", margin)
        return None
    # Sharpen: map the typical bin to 0 and the best to 1, then raise to the
    # 4th power, so Pa (~0.8 of Sa on real tanpuras) drops to ~0.4 and a
    # voice lingering on Pa can't outvote the drone.
    typical = float(np.median(scores))
    norm = np.clip((scores - typical) / ((scores[best] - typical) or 1.0), 0.0, 1.0)
    logger.info("Drone evidence: Sa pitch class %.0f cents, %.2fx ahead of rival", best * BIN_WIDTH_CENTS, margin)
    return norm**4


# ---------------------------------------------------------------------------
# Octave
# ---------------------------------------------------------------------------

def _pitch_class_to_hz(pitch_class_cents: float) -> float:
    """Hz (in the 64-128Hz octave) of a folded pitch class.

    Pitch classes here are 1200*log2(f) mod 1200, i.e. measured from 1 Hz, so
    the way back must also be anchored at a power of two times 1 Hz (64 Hz =
    2^6). The previous code anchored at 55 Hz, which is not a whole number of
    octaves above 1 Hz — every detected Sa came out ~262 cents (about 2.6
    semitones) too low, shifting every swara label after it.
    """
    return 64.0 * (2 ** (pitch_class_cents / 1200.0))


# The bulk of a Hindustani vocal line sits between mandra Pa and taar Pa.
RANGE_LOW_CENTS = -500.0
RANGE_HIGH_CENTS = 1900.0
# Coverage values this close count as a tie, broken by where the median sits.
OCTAVE_TIE = 0.05


def _best_octave_hz(pitch_class_cents: float, f0_hz: np.ndarray, voiced_prob: np.ndarray) -> tuple[float, float]:
    """Given a winning pitch class, choose its octave from the singer's range.

    Each octave of the pitch class inside the plausible tonic register is
    scored by the fraction of (confidence-weighted) voiced frames falling
    between its mandra Pa and taar Pa. Near-ties — e.g. a singer who only
    sings around madhya Sa fits both Sa and the octave below — go to the
    octave that puts the median sung note in madhya saptak (Sa..Ni).
    Returns (Sa Hz, coverage fraction).
    """
    valid = np.isfinite(f0_hz) & (f0_hz > 0)
    f0 = f0_hz[valid]
    weights = np.nan_to_num(voiced_prob[valid], nan=0.5)
    base_class_hz = _pitch_class_to_hz(pitch_class_cents)
    if len(f0) == 0:
        return base_class_hz, 0.0
    total = float(np.sum(weights)) or 1.0
    order = np.argsort(f0)
    cum = np.cumsum(weights[order])
    median_hz = float(f0[order][np.searchsorted(cum, cum[-1] / 2.0)])

    options: list[tuple[float, float, bool]] = []  # (hz, coverage, median in madhya)
    for k in range(-3, 6):
        hz = base_class_hz * (2**k)
        if not (MIN_TONIC_HZ * 0.9 <= hz <= MAX_TONIC_HZ * 1.1):
            continue
        cents = 1200.0 * np.log2(f0 / hz)
        inside = (cents >= RANGE_LOW_CENTS) & (cents <= RANGE_HIGH_CENTS)
        coverage = float(np.sum(weights[inside])) / total
        median_in_madhya = hz <= median_hz < 2 * hz
        options.append((hz, coverage, median_in_madhya))
    if not options:
        return base_class_hz, 0.0

    top = max(c for _, c, _ in options)
    tied = [o for o in options if top - o[1] <= OCTAVE_TIE]
    preferred = [o for o in tied if o[2]] or tied
    best = max(preferred, key=lambda o: o[1])
    return best[0], best[1]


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


def _refine_bin(curve: np.ndarray, b: int, radius: int) -> float:
    """Sub-bin peak position (parabolic) of `curve` near bin b, as fractional bins."""
    window = np.arange(b - radius, b + radius + 1)
    best = int(window[np.argmax(curve[window % N_BINS])])
    y0, y1, y2 = curve[(best - 1) % N_BINS], curve[best % N_BINS], curve[(best + 1) % N_BINS]
    denom = y0 - 2 * y1 + y2
    shift = 0.5 * (y0 - y2) / denom if denom != 0 else 0.0
    return best + float(np.clip(shift, -0.5, 0.5))


def detect_tonic(
    pitch_track: PitchTrack,
    top_n: int = 3,
    drone_y: Optional[np.ndarray] = None,
    drone_sr: Optional[int] = None,
    drone_is_accompaniment_stem: bool = False,
) -> TonicResult:
    """Detect Sa from the vocal pitch track, plus the drone when given.

    drone_y/drone_sr: the accompaniment stem (set drone_is_accompaniment_stem)
    or, without separation, the full mix. Optional — without it, or when no
    trustworthy drone is found in it, detection is vocal-only.
    """
    nyas = _nyas_weights(pitch_track)
    hist = _pitch_class_histogram(pitch_track.f0_hz, pitch_track.voiced_prob, nyas)
    if not np.any(hist):
        logger.warning("No voiced frames available for tonic detection")
        return TonicResult(detected_hz=0.0, confidence=0.0, candidates=[])

    hist_norm = hist / (hist.max() or 1.0)
    peak_bins, _ = find_peaks(np.concatenate([hist_norm, hist_norm[:5]]), distance=max(1, int(40 / BIN_WIDTH_CENTS)))
    peak_bins = [b % N_BINS for b in peak_bins]
    peak_bins = sorted(set(peak_bins), key=lambda b: -hist_norm[b])[:8]

    drone = drone_evidence(drone_y, drone_sr, pitch_track, drone_is_accompaniment_stem)
    candidate_bins = list(peak_bins)
    if drone is not None:
        drone_peaks, _ = find_peaks(np.concatenate([drone, drone[:5]]), distance=10)
        for b in sorted({int(p) % N_BINS for p in drone_peaks}, key=lambda b: -drone[b])[:3]:
            if all(_circular_distance(b, c) > 4 for c in candidate_bins):
                candidate_bins.append(b)

    vocal_scores = {b: _vocal_score(hist_norm, b) for b in candidate_bins}
    vocal_max = max(vocal_scores.values()) or 1.0

    scored: list[TonicCandidate] = []
    for b in candidate_bins:
        if drone is not None:
            score = DRONE_WEIGHT * float(np.max(drone[np.arange(b - 2, b + 3) % N_BINS])) + (1 - DRONE_WEIGHT) * (
                vocal_scores[b] / vocal_max
            )
            # The drone knows Sa's exact tuning better than the voice does.
            position = _refine_bin(drone, b, DRONE_REFINE_BINS)
        else:
            score = vocal_scores[b]
            position = _refine_bin(hist_norm, b, 1)
        pitch_class_cents = (position * BIN_WIDTH_CENTS) % 1200.0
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
    if not scored:
        return TonicResult(detected_hz=0.0, confidence=0.0, candidates=[])
    total_score = sum(c.score for c in scored) or 1.0
    for c in scored:
        c.confidence = round(c.score / total_score, 3)

    # pYIN-style monophonic pitch trackers are octave-ambiguous, and so is this
    # heuristic by extension: the winning pitch *class* can be right while the
    # octave is wrong by a factor of two. Offer each candidate's octave-up and
    # octave-down twin too, so a wrong octave has a one-click fix.
    scored = _with_octave_alternatives(scored)

    best = scored[0]
    method = "heuristic-multi-evidence+drone" if drone is not None else "heuristic-multi-evidence"
    logger.info(
        "Tonic detected: %.2f Hz (confidence %.2f, %s), %d candidates",
        best.frequency_hz, best.confidence, method, len(scored),
    )
    return TonicResult(detected_hz=best.frequency_hz, confidence=best.confidence, candidates=scored, method=method)
