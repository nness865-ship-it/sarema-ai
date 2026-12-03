from app.analysis.section_detection import detect_sections
from app.analysis.swar_transcription import SwarEvent


def event(start: float, duration: float) -> SwarEvent:
    return SwarEvent(
        swar="Sa",
        sargam="Sa",
        octave_label="madhya",
        octave=0,
        start_time=start,
        end_time=start + duration,
        duration=duration,
        mean_hz=261.6,
        cents_from_sa=0.0,
        deviation_cents=0.0,
        confidence=1.0,
        stability="stable",
    )


class TestDetectSections:
    def test_empty_events_produce_no_sections(self):
        assert detect_sections([], 30.0) == []

    def test_zero_or_negative_total_duration_produces_no_sections(self):
        assert detect_sections([event(0, 1)], 0.0) == []
        assert detect_sections([event(0, 1)], -5.0) == []

    def test_sparse_long_notes_are_labeled_alap_like(self):
        # ~1 note per 2 seconds, each held 1s -> low rate, long duration
        events = [event(t, 1.0) for t in [0, 2, 4, 6]]
        sections = detect_sections(events, total_duration=8.0)
        assert all(s.label == "alap-like" for s in sections)

    def test_very_fast_short_notes_are_labeled_taan_like(self):
        # far more than 3 notes/sec within an 8s window
        events = [event(t * 0.1, 0.05) for t in range(80)]
        sections = detect_sections(events, total_duration=8.0)
        assert any(s.label == "taan-like" for s in sections)

    def test_a_moderate_rate_with_short_notes_is_composition_like(self):
        # ~2 notes/sec, short notes - too fast/short for alap, not fast
        # enough for taan-like.
        events = [event(t * 0.5, 0.2) for t in range(16)]
        sections = detect_sections(events, total_duration=8.0)
        assert any(s.label == "composition-like" for s in sections)

    def test_adjacent_windows_with_the_same_label_are_merged_into_one_segment(self):
        # a long uniform alap-like stretch covering several windows
        events = [event(t, 1.0) for t in range(0, 20, 2)]
        sections = detect_sections(events, total_duration=20.0)
        assert len(sections) == 1
        assert sections[0].start_time == 0.0
        assert sections[0].end_time == 20.0

    def test_a_label_change_produces_separate_segments(self):
        alap_part = [event(t, 1.0) for t in [0, 2, 4, 6]]  # sparse, long
        taan_part = [event(8 + t * 0.05, 0.02) for t in range(160)]  # very fast
        sections = detect_sections(alap_part + taan_part, total_duration=16.0)
        labels = [s.label for s in sections]
        assert "alap-like" in labels
        assert "taan-like" in labels
        assert len(sections) >= 2

    def test_segments_cover_from_zero_to_the_total_duration(self):
        events = [event(t, 0.3) for t in range(0, 12)]
        sections = detect_sections(events, total_duration=12.0)
        assert sections[0].start_time == 0.0
        assert sections[-1].end_time == 12.0
