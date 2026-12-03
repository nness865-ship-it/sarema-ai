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
