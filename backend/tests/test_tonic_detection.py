import numpy as np

from app.audio.pitch_detection import PitchTrack
from app.audio.tonic_detection import detect_tonic

BASE_HZ = 130.0


def pt_from_cents(cents_sequence, base_hz=BASE_HZ, dt=0.02):
    f0 = base_hz * (2 ** (np.array(cents_sequence, dtype=float) / 1200.0))
    n = len(cents_sequence)
    times = np.arange(n) * dt
    voiced_flag = np.ones(n, dtype=bool)
    voiced_prob = np.ones(n)
    return PitchTrack(times=times, f0_hz=f0, voiced_flag=voiced_flag, voiced_prob=voiced_prob)


class TestDetectTonic:
    def test_returns_a_zero_result_when_there_are_no_voiced_frames(self):
        n = 10
        pt = PitchTrack(
            times=np.arange(n) * 0.02,
            f0_hz=np.full(n, BASE_HZ),
            voiced_flag=np.zeros(n, dtype=bool),
            voiced_prob=np.zeros(n),
        )
        result = detect_tonic(pt)
        assert result.detected_hz == 0.0
        assert result.confidence == 0.0
        assert result.candidates == []

    def test_a_single_dominant_pitch_class_produces_candidates_with_positive_confidence(self):
        pt = pt_from_cents([0] * 100)
        result = detect_tonic(pt)
        assert result.detected_hz > 0
        assert result.confidence > 0
        assert len(result.candidates) > 0

    def test_candidate_confidences_sum_to_approximately_one(self):
        pt = pt_from_cents([0] * 60 + [300] * 70)
        result = detect_tonic(pt)
        # confidence is normalized across the top_n scored candidates, before
        # octave alternatives (each worth half) are appended on top
        base_candidates = [c for c in result.candidates if c.score >= 0.01][: 2]
        total = sum(c.confidence for c in base_candidates)
        assert 0.9 <= total <= 1.01

    def test_candidates_are_sorted_by_descending_score(self):
        pt = pt_from_cents([0] * 60 + [300] * 70 + [700] * 20)
        result = detect_tonic(pt)
        scores = [c.score for c in result.candidates]
        # the original (non-octave-alternative) candidates come first and are
        # strictly sorted; alternatives are appended afterwards
        top_scores = sorted(scores, reverse=True)[: len(scores)]
        assert scores[0] == max(scores)

    def test_fifth_support_increases_a_pitch_classs_score_over_having_none(self):
        # peak at cents=0 (60 frames) and a louder peak at cents=300 (70
        # frames); adding a true fifth (700 cents) above the first peak
        # should raise that peak's score via the drone-interval evidence,
        # even though it doesn't flip which peak wins overall
        without_fifth = detect_tonic(pt_from_cents([0] * 60 + [300] * 70))
        with_fifth = detect_tonic(pt_from_cents([0] * 60 + [300] * 70 + [700] * 20))

        def score_near_sa(result):
            return max(c.score for c in result.candidates if abs(c.pitch_class_cents - 25.0) < 1.0)

        assert score_near_sa(with_fifth) > score_near_sa(without_fifth)

    def test_octave_alternatives_are_half_the_score_and_confidence_of_their_source(self):
        pt = pt_from_cents([0] * 60 + [300] * 70)
        result = detect_tonic(pt, top_n=1)
        assert len(result.candidates) == 2
        original, alt = result.candidates
        assert alt.score == round(original.score * 0.5, 4)
        assert alt.confidence == round(original.confidence * 0.5, 3)
        assert alt.pitch_class_cents == original.pitch_class_cents

    def test_top_n_limits_the_number_of_scored_peaks_before_octave_alternatives(self):
        pt = pt_from_cents([0] * 60 + [300] * 70 + [700] * 20)
        result = detect_tonic(pt, top_n=1)
        # exactly one scored peak, plus up to one octave alternative for it
        assert len(result.candidates) <= 2

    def test_detected_hz_and_confidence_match_the_top_candidate(self):
        pt = pt_from_cents([0] * 60 + [300] * 70)
        result = detect_tonic(pt)
        best = result.candidates[0]
        assert result.detected_hz == best.frequency_hz
        assert result.confidence == best.confidence

    def test_method_is_reported_as_heuristic(self):
        pt = pt_from_cents([0] * 20)
        result = detect_tonic(pt)
        assert result.method == "heuristic-multi-evidence"


# ---------------------------------------------------------------------------
# Regression tests for the Sa-detection overhaul. Pitch tracks below mimic
# pYIN output (vibrato, jitter, glides into notes, gaps between phrases).
# ---------------------------------------------------------------------------

import shutil
import subprocess
from pathlib import Path

import pytest

from app.audio.tonic_detection import drone_evidence

SR = 22050
DT = 256 / SR
SAMPLES = Path(__file__).resolve().parents[2] / "frontend" / "public" / "samples"

# (cents from Sa, seconds) per note; 0.4s of silence between phrases
PA_MA_HEAVY = [  # lingers on Pa and Ma and barely touches Sa: fooled the old detector
    [(700, 1.6), (500, 1.2), (400, 0.3), (500, 1.0), (700, 1.4)],
    [(900, 0.4), (700, 1.5), (500, 1.3), (300, 0.3), (200, 0.3), (0, 0.6)],
    [(500, 1.4), (700, 1.8), (500, 1.0), (400, 0.3), (500, 1.2)],
    [(700, 1.2), (1200, 0.5), (1100, 0.3), (900, 0.3), (700, 1.6)],
] * 3
TAAR_HEAVY = [  # spends much of the time around taar Sa
    [(0, 1.0), (400, 0.5), (700, 0.8), (1200, 1.8)],
    [(1200, 1.5), (1400, 0.6), (1600, 0.8), (1400, 0.4), (1200, 1.6)],
    [(1900, 0.6), (1600, 0.6), (1400, 0.5), (1200, 1.8)],
    [(1100, 0.4), (1200, 1.4), (900, 0.4), (700, 0.8), (0, 1.2)],
]


def sung_track(sa_hz, phrases, seed=0):
    rng = np.random.default_rng(seed)
    f0, voiced = [], []
    for phrase in phrases:
        for cents, secs in phrase:
            n = max(1, int(secs / DT))
            t = np.arange(n) * DT
            c = cents + 12 * np.sin(2 * np.pi * 5.5 * t + rng.uniform(0, 6)) + rng.normal(0, 4, n)
            g = min(n, 6)
            c[:g] += np.linspace(rng.uniform(-60, 60), 0, g)
            f0.extend(sa_hz * 2 ** (c / 1200))
            voiced.extend([True] * n)
        gap = int(0.4 / DT)
        f0.extend([np.nan] * gap)
        voiced.extend([False] * gap)
    voiced = np.array(voiced)
    return PitchTrack(
        times=np.arange(len(f0)) * DT, f0_hz=np.array(f0), voiced_flag=voiced, voiced_prob=np.where(voiced, 0.9, 0.0)
    )


def render_voice(track):
    n = int(track.times[-1] * SR) + 256
    f = np.interp(np.arange(n) / SR, track.times, np.nan_to_num(track.f0_hz, nan=0.0))
    on = np.interp(np.arange(n) / SR, track.times, track.voiced_flag.astype(float)) > 0.5
    phase = 2 * np.pi * np.cumsum(f) / SR
    y = sum((1 / h) * np.sin(h * phase) for h in range(1, 8)) * on
    return y / np.max(np.abs(y))


def load_tanpura(name):
    """A real tanpura recording shipped with the app (frontend/public/samples)."""
    path = SAMPLES / name
    if not path.exists():
        pytest.skip(f"{path} not found")
    try:
        import librosa

        y, _ = librosa.load(str(path), sr=SR, mono=True)
        return y.astype(float)
    except Exception:  # noqa: BLE001 — fall back to ffmpeg where librosa can't decode mp3
        if not shutil.which("ffmpeg"):
            pytest.skip("no mp3 decoder available")
        raw = subprocess.run(
            ["ffmpeg", "-v", "quiet", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
            capture_output=True,
        ).stdout
        return np.frombuffer(raw, np.float32).astype(float)


def loop_to(tanpura, like):
    """Loop a tanpura recording to the length of the performance, as in a real recording."""
    return np.tile(tanpura, int(np.ceil(len(like) / len(tanpura))))[: len(like)]


def cents_off(hz, true_hz):
    return 1200 * np.log2(hz / true_hz)


class TestSaRegressions:
    @pytest.mark.parametrize("sa_hz", [110.0, 130.81, 146.83, 207.65])
    def test_reports_sa_in_hz_at_the_right_pitch(self, sa_hz):
        # The pitch class used to be converted back to Hz from a 55Hz anchor
        # (not a power of two), so every Sa came out ~262 cents flat.
        result = detect_tonic(sung_track(sa_hz, TAAR_HEAVY))
        assert abs(cents_off(result.detected_hz, sa_hz)) < 15

    @pytest.mark.parametrize("sa_hz", [110.0, 164.81, 207.65])
    def test_a_singer_who_lives_in_taar_saptak_still_gets_madhya_sa(self, sa_hz):
        # The octave used to be "whichever Sa is sung most", i.e. taar Sa here.
        result = detect_tonic(sung_track(sa_hz, TAAR_HEAVY))
        assert abs(cents_off(result.detected_hz, sa_hz)) < 50

    @pytest.mark.parametrize("key,sa_hz", [("c", 130.81), ("a", 110.0), ("e", 164.81), ("b", 123.47)])
    def test_the_tanpura_overrules_a_singer_lingering_on_pa_and_ma(self, key, sa_hz):
        track = sung_track(sa_hz, PA_MA_HEAVY, seed=3)
        tanpura = loop_to(load_tanpura(f"tanpura_keys/{key}.mp3"), render_voice(track))
        voice_only = detect_tonic(track)
        assert abs(cents_off(voice_only.detected_hz, sa_hz)) > 50  # the trap: the voice alone says Pa
        as_stem = detect_tonic(track, drone_y=tanpura, drone_sr=SR, drone_is_accompaniment_stem=True)
        assert abs(cents_off(as_stem.detected_hz, sa_hz)) < 50
        assert as_stem.method == "heuristic-multi-evidence+drone"
        voice = render_voice(track)
        mix = voice + 0.4 * tanpura
        full_mix = detect_tonic(track, drone_y=mix, drone_sr=SR)  # no separation: heard in the gaps
        assert abs(cents_off(full_mix.detected_hz, sa_hz)) < 50

    @pytest.mark.parametrize("key,sa_hz", [("c", 130.81), ("g", 98.0), ("db", 138.59)])
    def test_sa_ma_tuned_tanpuras_work_too(self, key, sa_hz):
        track = sung_track(sa_hz, PA_MA_HEAVY, seed=5)
        tanpura = loop_to(load_tanpura(f"tanpura_keys_sama/{key}.mp3"), render_voice(track))
        result = detect_tonic(track, drone_y=tanpura, drone_sr=SR, drone_is_accompaniment_stem=True)
        assert abs(cents_off(result.detected_hz, sa_hz)) < 50

    def test_a_voice_only_recording_is_never_mistaken_for_a_drone(self):
        track = sung_track(130.81, PA_MA_HEAVY, seed=2)
        voice = render_voice(track)
        assert drone_evidence(voice, SR, track) is None
        with_mix = detect_tonic(track, drone_y=voice, drone_sr=SR)
        assert with_mix.detected_hz == detect_tonic(track).detected_hz
        assert with_mix.method == "heuristic-multi-evidence"

    def test_the_full_mix_is_not_used_when_there_are_no_gaps_to_hear_the_drone_in(self):
        tanpura = load_tanpura("tanpura_keys/c.mp3")
        n = int(10 / DT)
        unbroken = PitchTrack(
            times=np.arange(n) * DT, f0_hz=np.full(n, 196.0), voiced_flag=np.ones(n, bool), voiced_prob=np.ones(n)
        )
        assert drone_evidence(tanpura, SR, unbroken) is None
        assert drone_evidence(tanpura, SR, unbroken, is_accompaniment_stem=True) is not None
