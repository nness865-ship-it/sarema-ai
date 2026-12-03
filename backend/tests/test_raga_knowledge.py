from app.analysis.music_theory import SWAR_DEFS
from app.analysis.raga_knowledge import RAGAS, RAGA_BY_NAME

VALID_SHORT_CODES = {s.short for s in SWAR_DEFS}
VALID_TIME_OF_DAY = {"", "morning", "late_morning", "afternoon", "dusk", "evening", "night", "late_night"}


def all_notes(raga):
    return raga.aroh + raga.avroh + raga.pakad + raga.varjit + [raga.vadi, raga.samvadi]


def base_code(note: str) -> str:
    # Some entries carry a parenthetical octave annotation (e.g.
    # "Ni_komal(lower)"), same convention raga_phrases._resolve_notes
    # strips before matching against the real short codes.
    return note.split("(")[0].strip()


class TestRagaKnowledgeIntegrity:
    """Regression protection against a typo'd swar code or an inconsistent
    field in the hand-authored raga reference data - these are the facts
    raga_identification.py matches against, so a bad entry here produces a
    wrong 'textbook says' answer for every raga that shares the mistake."""

    def test_at_least_the_documented_16_ragas_are_present(self):
        assert len(RAGAS) >= 16

    def test_every_raga_name_is_unique(self):
        names = [r.name for r in RAGAS]
        assert len(names) == len(set(names))

    def test_raga_by_name_indexes_every_raga(self):
        assert len(RAGA_BY_NAME) == len(RAGAS)
        for raga in RAGAS:
            assert RAGA_BY_NAME[raga.name] is raga

    def test_every_swar_reference_is_a_real_short_code(self):
        for raga in RAGAS:
            for note in all_notes(raga):
                assert base_code(note) in VALID_SHORT_CODES, f"{raga.name}: unrecognized swar code {note!r}"

    def test_aroh_and_avroh_are_never_empty(self):
        for raga in RAGAS:
            assert len(raga.aroh) > 0
            assert len(raga.avroh) > 0

    def test_vadi_and_samvadi_are_not_listed_as_varjit_notes(self):
        # vadi/samvadi are a raga's most-emphasized notes - listing one as
        # also "dropped" (varjit) would be self-contradictory.
        for raga in RAGAS:
            assert raga.vadi not in raga.varjit, f"{raga.name}: vadi is also varjit"
            assert raga.samvadi not in raga.varjit, f"{raga.name}: samvadi is also varjit"

    def test_a_varjit_note_never_also_appears_in_the_aroh(self):
        # varjit ("dropped") notes are documented as dropped in ascent; some
        # ragas (asymmetric jati, e.g. Audav-Sampurna) legitimately use a
        # dropped note again in the avroh, so only the aroh is checked here.
        for raga in RAGAS:
            for note in raga.varjit:
                assert note not in raga.aroh, f"{raga.name}: varjit note {note!r} appears in aroh"

    def test_time_of_day_is_one_of_the_documented_values(self):
        for raga in RAGAS:
            assert raga.time_of_day in VALID_TIME_OF_DAY, f"{raga.name}: unrecognized time_of_day {raga.time_of_day!r}"

    def test_jati_is_a_hyphenated_ascent_descent_pair(self):
        for raga in RAGAS:
            assert "-" in raga.jati, f"{raga.name}: jati {raga.jati!r} isn't an 'Ascent-Descent' pair"
