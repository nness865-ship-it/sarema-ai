import numpy as np
import pytest

from app.audio.pitch_detection import PitchTrack
from app.analysis.swar_transcription import SwarEvent, swar_distribution, transcribe_swars

TONIC = 261.6


def make_pitch_track(cents_sequence, dt=0.02, voiced=None):
    n = len(cents_sequence)
    f0 = TONIC * (2 ** (np.array(cents_sequence, dtype=float) / 1200.0))
    times = np.arange(n) * dt
    voiced_flag = np.ones(n, dtype=bool) if voiced is None else np.array(voiced, dtype=bool)
    prob = np.ones(n)
    return PitchTrack(times=times, f0_hz=f0, voiced_flag=voiced_flag, voiced_prob=prob)


class TestTranscribeSwars:
    def test_rejects_a_non_positive_tonic(self):
        pt = make_pitch_track([0] * 5)
        with pytest.raises(ValueError):
            transcribe_swars(pt, 0)

    def test_a_long_stable_run_produces_one_stable_event_at_sa(self):
        pt = make_pitch_track([0] * 10)
        result = transcribe_swars(pt, TONIC)
        assert len(result.events) == 1
        event = result.events[0]
        assert event.swar == "Sa"
        assert event.stability == "stable"
        assert event.cents_from_sa == 0.0
        assert event.confidence == 1.0

    def test_a_single_voiced_frame_is_too_short_to_form_an_event(self):
        pt = make_pitch_track([0])
        result = transcribe_swars(pt, TONIC)
        assert result.events == []

    def test_an_unvoiced_frame_has_no_cents_or_hz_in_the_contour(self):
        pt = make_pitch_track([0, 0], voiced=[False, True])
        result = transcribe_swars(pt, TONIC)
        assert result.contour[0].cents_from_sa is None
        assert result.contour[0].hz is None
        assert result.contour[1].cents_from_sa is not None

    def test_contour_has_one_point_per_input_frame(self):
        pt = make_pitch_track([0, 100, 200, 0])
        result = transcribe_swars(pt, TONIC)
        assert len(result.contour) == 4

    def test_a_clear_jump_between_two_swars_produces_two_separate_events(self):
        # Sa for 6 frames, then Pa (700 cents) for 6 frames
        pt = make_pitch_track([0] * 6 + [700] * 6)
        result = transcribe_swars(pt, TONIC)
        assert [e.swar for e in result.events] == ["Sa", "Pa"]
        assert result.events[0].end_time < result.events[1].start_time

    def test_a_high_variance_run_is_flagged_as_ornamented(self):
        pt = make_pitch_track([0, 38] * 6)
        result = transcribe_swars(pt, TONIC)
        assert len(result.events) == 1
        assert result.events[0].stability == "ornamented"

    def test_confidence_is_never_below_the_floor(self):
        # a strongly oscillating but still-grouped run should clamp to the 0.1 floor, not go negative
        pt = make_pitch_track([0, 39] * 10)
        result = transcribe_swars(pt, TONIC)
        for event in result.events:
            assert 0.1 <= event.confidence <= 1.0

    def test_reports_the_given_tonic_on_the_result(self):
        pt = make_pitch_track([0] * 5)
        result = transcribe_swars(pt, TONIC)
        assert result.tonic_hz == TONIC


class TestSwarDistribution:
    def _event(self, swar, duration):
        return SwarEvent(
            swar=swar, sargam=swar[:2], octave_label="madhya", octave=0,
            start_time=0.0, end_time=duration, duration=duration, mean_hz=261.6,
            cents_from_sa=0.0, deviation_cents=0.0, confidence=1.0, stability="stable",
        )

    def test_sums_duration_per_swar(self):
        events = [self._event("Sa", 1.0), self._event("Re", 0.5), self._event("Sa", 0.5)]
        dist = swar_distribution(events)
        assert dist["Sa"] == 1.5
        assert dist["Re"] == 0.5

    def test_sorts_by_descending_total_duration(self):
        events = [self._event("Re", 0.2), self._event("Sa", 1.0)]
        dist = swar_distribution(events)
        assert list(dist.keys()) == ["Sa", "Re"]

    def test_returns_an_empty_dict_for_no_events(self):
        assert swar_distribution([]) == {}

    def test_rounds_to_three_decimals(self):
        events = [self._event("Sa", 0.1111111)]
        dist = swar_distribution(events)
        assert dist["Sa"] == 0.111
