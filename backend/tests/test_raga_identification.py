from app.analysis.raga_identification import DISPLAY_TO_SHORT, identify_raga
from app.analysis.raga_knowledge import RAGA_BY_NAME
from app.analysis.swar_transcription import SwarEvent


def event(display_swar: str, duration: float = 1.0) -> SwarEvent:
    return SwarEvent(
        swar=display_swar,
        sargam="",
        octave_label="madhya",
        octave=0,
        start_time=0.0,
        end_time=duration,
        duration=duration,
        mean_hz=261.6,
        cents_from_sa=0.0,
        deviation_cents=0.0,
        confidence=1.0,
        stability="stable",
    )


def display_for(short_code: str) -> str:
    from app.analysis.raga_identification import SHORT_TO_DISPLAY

    return SHORT_TO_DISPLAY[short_code.split("(")[0].strip()]


def events_for_raga(raga_name: str, duration_each: float = 1.0) -> list[SwarEvent]:
    """Builds swar events covering exactly a known raga's own aroh+avroh
    swar set, so it should come out on top of its own candidate list."""
    raga = RAGA_BY_NAME[raga_name]
    swars = set(raga.aroh) | set(raga.avroh)
    return [event(display_for(s), duration_each) for s in swars]


class TestIdentifyRaga:
    def test_empty_input_returns_no_candidates(self):
        assert identify_raga([]) == []

    def test_a_performance_using_exactly_a_known_ragas_full_swar_set_ranks_it_first(self):
        events = events_for_raga("Bhupali")  # pentatonic, unambiguous swar set
        candidates = identify_raga(events)
        assert candidates[0].raga == "Bhupali"
        assert candidates[0].match_score > 0

    def test_matched_and_missing_swars_reflect_actual_overlap(self):
        # Bhupali's full swar set: Sa Re Ga Pa Dha (no Ma, no Ni)
        events = events_for_raga("Bhupali")
        candidates = identify_raga(events)
        top = candidates[0]
        assert top.missing_swars == []
        assert len(top.matched_swars) == 5

    def test_a_note_outside_the_ragas_scale_is_reported_as_unexpected(self):
        events = events_for_raga("Bhupali") + [event(display_for("Ni"), 0.1)]
        candidates = identify_raga(events)
        bhupali = next(c for c in candidates if c.raga == "Bhupali")
        assert "Ni" in " ".join(bhupali.unexpected_swars) or len(bhupali.unexpected_swars) > 0

    def test_vadi_presence_is_detected_and_flagged(self):
        raga = RAGA_BY_NAME["Bhupali"]
        events = events_for_raga("Bhupali")
        candidates = identify_raga(events)
        top = next(c for c in candidates if c.raga == "Bhupali")
        assert top.vadi_present is True

    def test_results_are_sorted_by_match_score_descending(self):
        events = events_for_raga("Yaman")
        candidates = identify_raga(events)
        scores = [c.match_score for c in candidates]
        assert scores == sorted(scores, reverse=True)

    def test_respects_the_top_n_limit(self):
        events = events_for_raga("Yaman")
        candidates = identify_raga(events, top_n=2)
        assert len(candidates) <= 2

    def test_unrecognized_display_names_are_ignored_rather_than_crashing(self):
        bogus = event("NotARealSwarName", 1.0)
        candidates = identify_raga([bogus])
        # nothing recognized -> same as no usable performance
        assert candidates == []

    def test_match_score_is_a_plain_float_never_negative(self):
        events = events_for_raga("Bhupali") + [event(display_for("Ni"), 5.0)]
        candidates = identify_raga(events)
        for c in candidates:
            assert c.match_score >= 0.0

    def test_ragas_sharing_the_exact_same_swar_set_disclose_the_ambiguity_in_reasoning(self):
        # Find a real pair of ragas (if any exist in the knowledge base)
        # that share a swar-set signature, and confirm the disclosure note
        # appears rather than a false sense of certainty.
        from app.analysis.raga_identification import _SHARED_SIGNATURE

        shared_names = [name for name, others in _SHARED_SIGNATURE.items() if others]
        if not shared_names:
            return  # no ambiguous pair exists in the current knowledge base
        name = shared_names[0]
        events = events_for_raga(name)
        candidates = identify_raga(events)
        top = next(c for c in candidates if c.raga == name)
        assert "cannot distinguish" in top.reasoning
