from app.analysis.phrase_evaluation import evaluate_attempt
from app.analysis.raga_phrases import PhraseNote, SARGAM_TO_DISPLAY
from app.analysis.swar_transcription import SwarEvent


def note(sargam: str) -> PhraseNote:
    return PhraseNote(short=sargam, sargam=sargam, display=sargam, semitone=0)


def event(sargam: str, duration: float = 0.3) -> SwarEvent:
    return SwarEvent(
        swar=sargam,
        sargam=sargam,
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


class TestEvaluateAttempt:
    def test_perfect_match_scores_1_with_no_missing_or_extra(self):
        target = [note("Sa"), note("Re"), note("Ga")]
        sung = [event("Sa"), event("Re"), event("Ga")]
        result = evaluate_attempt(target, sung)
        assert result.score == 1.0
        assert result.missing == []
        assert result.extra == []

    def test_a_missing_note_is_reported_and_lowers_the_score(self):
        target = [note("Sa"), note("Re"), note("Ga")]
        sung = [event("Sa"), event("Ga")]
        result = evaluate_attempt(target, sung)
        assert result.score < 1.0
        assert len(result.missing) == 1

    def test_an_extra_sung_note_is_reported_but_does_not_lower_the_score(self):
        # score is defined relative to the target length only
        target = [note("Sa"), note("Re")]
        sung = [event("Sa"), event("Re"), event("Ga")]
        result = evaluate_attempt(target, sung)
        assert result.score == 1.0
        assert len(result.extra) == 1

    def test_empty_target_phrase_scores_0_rather_than_dividing_by_zero(self):
        result = evaluate_attempt([], [event("Sa")])
        assert result.score == 0.0

    def test_no_sung_events_at_all_scores_0_with_everything_missing(self):
        target = [note("Sa"), note("Re"), note("Ga")]
        result = evaluate_attempt(target, [])
        assert result.score == 0.0
        assert len(result.missing) == 3

    def test_collapses_consecutive_duplicate_swars_into_one(self):
        # A held Sa produces many short events at the same swar; this must
        # not be scored as if the learner sang "Sa Sa Sa Sa".
        target = [note("Sa"), note("Re")]
        sung = [event("Sa"), event("Sa"), event("Sa"), event("Re")]
        result = evaluate_attempt(target, sung)
        assert result.sung_sargam == ["Sa", "Re"]
        assert result.score == 1.0

    def test_filters_out_very_brief_transient_events_before_scoring(self):
        target = [note("Sa"), note("Re")]
        # a 0.05s blip between Sa and Re shouldn't count as a real sung note
        sung = [event("Sa", duration=0.3), event("Ga", duration=0.05), event("Re", duration=0.3)]
        result = evaluate_attempt(target, sung)
        assert result.sung_sargam == ["Sa", "Re"]
        assert result.score == 1.0

    def test_feedback_text_reflects_the_score_band(self):
        target = [note("Sa"), note("Re"), note("Ga"), note("Ma")]
        well_sung = evaluate_attempt(target, [event(s) for s in ["Sa", "Re", "Ga", "Ma"]])
        assert "Well sung" in well_sung.feedback

        not_sung = evaluate_attempt(target, [])
        assert "Not quite" in not_sung.feedback

    def test_missing_and_extra_use_sargam_display_names_not_raw_codes(self):
        target = [note("Re")]  # shuddha Re - its real sargam code is "Re" itself
        sung = [event("re")]  # komal re's real sargam code is "re"
        result = evaluate_attempt(target, sung)
        assert result.missing == [SARGAM_TO_DISPLAY["Re"]]
        assert result.extra == [SARGAM_TO_DISPLAY["re"]]
        # the real display names are human-readable, not just the raw code
        assert result.missing != ["Re"]
        assert result.extra != ["re"]
