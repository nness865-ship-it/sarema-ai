from app.analysis.swar_transcription import SwarEvent
from app.analysis.taan_detection import detect_taans


def event(sargam: str, start: float, duration: float = 0.1, cents_from_sa: float = 0.0) -> SwarEvent:
    return SwarEvent(
        swar=sargam,
        sargam=sargam,
        octave_label="madhya",
        octave=0,
        start_time=start,
        end_time=start + duration,
        duration=duration,
        mean_hz=261.6,
        cents_from_sa=cents_from_sa,
        deviation_cents=0.0,
        confidence=1.0,
        stability="stable",
    )


def fast_run(sargams, start=0.0, duration=0.1, gap=0.0, cents_step=100.0):
    """Builds a sequence of fast, contiguous events, optionally ascending in
    cents_from_sa by cents_step per note."""
    events = []
    t = start
    for i, s in enumerate(sargams):
        events.append(event(s, t, duration, cents_from_sa=i * cents_step))
        t += duration + gap
    return events


class TestDetectTaans:
    def test_a_fast_run_of_5_or_more_notes_is_detected(self):
        events = fast_run(["Sa", "Re", "Ga", "Ma", "Pa"])
        candidates = detect_taans(events)
        assert len(candidates) == 1
        assert candidates[0].note_count == 5
        assert candidates[0].swar_sequence == ["Sa", "Re", "Ga", "Ma", "Pa"]

    def test_a_run_shorter_than_the_minimum_note_count_is_not_detected(self):
        events = fast_run(["Sa", "Re", "Ga", "Ma"])  # only 4
        assert detect_taans(events) == []

    def test_sustained_slow_notes_are_not_detected_as_a_taan(self):
        events = fast_run(["Sa", "Re", "Ga", "Ma", "Pa"], duration=0.5)  # too slow
        assert detect_taans(events) == []

    def test_a_long_sustained_note_breaks_the_run_and_flushes_it(self):
        fast_part = fast_run(["Sa", "Re", "Ga", "Ma", "Pa"])
        sustained = event("Dha", start=fast_part[-1].end_time, duration=1.0)
        more_fast = fast_run(["Ni", "Sa"], start=sustained.end_time)
        candidates = detect_taans([*fast_part, sustained, *more_fast])
        # the sustained note breaks the run; the trailing 2-note run is too
        # short on its own to count, so only the first run is a candidate.
        assert len(candidates) == 1
        assert candidates[0].swar_sequence == ["Sa", "Re", "Ga", "Ma", "Pa"]

    def test_a_large_gap_between_notes_breaks_the_run(self):
        first = fast_run(["Sa", "Re", "Ga", "Ma", "Pa"])
        second = fast_run(["Ga", "Ma", "Pa", "Dha", "Ni"], start=first[-1].end_time + 1.0)
        candidates = detect_taans([*first, *second])
        assert len(candidates) == 2

    def test_reports_notes_per_second_consistent_with_the_run_timing(self):
        events = fast_run(["Sa", "Re", "Ga", "Ma", "Pa"], duration=0.1)
        candidates = detect_taans(events)
        total_duration = events[-1].end_time - events[0].start_time
        expected_rate = round(len(events) / total_duration, 2)
        assert candidates[0].notes_per_second == expected_rate

    def test_detects_ascending_direction(self):
        events = fast_run(["Sa", "Re", "Ga", "Ma", "Pa"], cents_step=100.0)
        candidates = detect_taans(events)
        assert candidates[0].direction == "ascending"

    def test_detects_descending_direction(self):
        events = fast_run(["Pa", "Ma", "Ga", "Re", "Sa"], cents_step=-100.0)
        candidates = detect_taans(events)
        assert candidates[0].direction == "descending"

    def test_detects_mixed_direction_for_a_zigzagging_run(self):
        events = []
        t = 0.0
        cents = [0, 100, 50, 150, 80, 200]
        for i, c in enumerate(cents):
            events.append(event(f"n{i}", t, 0.1, cents_from_sa=c))
            t += 0.1
        candidates = detect_taans(events)
        assert candidates[0].direction == "mixed"

    def test_empty_input_produces_no_candidates(self):
        assert detect_taans([]) == []
