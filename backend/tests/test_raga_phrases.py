import pytest

from app.analysis.raga_knowledge import RagaDef
from app.analysis.raga_phrases import (
    MAX_TAAN_NOTES,
    generate_taan,
    get_phrase,
    get_raga,
    list_ragas,
)


def make_raga(**overrides) -> RagaDef:
    defaults = dict(
        name="TestRaga",
        thaat="Kalyan",
        aroh=["Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni", "Sa"],
        avroh=["Sa", "Ni", "Dha", "Pa", "Ma", "Ga", "Re", "Sa"],
        vadi="Sa",
        samvadi="Pa",
        jati="Sampurna-Sampurna",
        pakad=["Sa", "Re", "Ga", "Sa"],
    )
    defaults.update(overrides)
    return RagaDef(**defaults)


class TestListAndGetRaga:
    def test_list_ragas_returns_the_known_raga_catalog(self):
        ragas = list_ragas()
        assert len(ragas) > 0
        assert all(hasattr(r, "aroh") for r in ragas)

    def test_get_raga_finds_a_known_raga_by_name(self):
        raga = get_raga("Yaman")
        assert raga.name == "Yaman"

    def test_get_raga_raises_for_an_unknown_name(self):
        with pytest.raises(ValueError, match="Unknown raga"):
            get_raga("NotARealRaga")


class TestGeneratedTaan:
    def test_builds_an_ascending_then_descending_palta_run(self):
        raga = make_raga(aroh=["Sa", "Re", "Ga", "Ma"], avroh=["Ma", "Ga", "Re", "Sa"])
        taan = generate_taan(raga)
        # aroh palta: Sa Re Ga Re, Re Ga Ma Ga (2 windows of 4 = 8 notes)
        # avroh palta: Ma Ga Re Ga, Ga Re Sa Re (2 windows of 4 = 8 notes)
        assert [n.short for n in taan[:4]] == ["Sa", "Re", "Ga", "Re"]
        assert [n.short for n in taan[8:12]] == ["Ma", "Ga", "Re", "Ga"]

    def test_falls_back_to_plain_aroh_plus_avroh_when_either_is_too_short_for_a_palta_turn(self):
        raga = make_raga(aroh=["Sa", "Re"], avroh=["Re", "Sa"])
        taan = generate_taan(raga)
        assert [n.short for n in taan] == ["Sa", "Re", "Re", "Sa"]

    def test_truncates_to_the_max_taan_note_cap(self):
        # a long aroh/avroh produces more than MAX_TAAN_NOTES after the palta turn
        long_scale = ["Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni", "Sa", "Re", "Ga"]
        raga = make_raga(aroh=long_scale, avroh=list(reversed(long_scale)))
        taan = generate_taan(raga)
        assert len(taan) <= MAX_TAAN_NOTES

    def test_skips_entries_with_no_matching_swar_short_code(self):
        raga = make_raga(aroh=["Sa", "NotAReal Swar", "Re", "Ga"], avroh=["Ga", "Re", "Sa"])
        taan = generate_taan(raga)
        assert "NotAReal Swar" not in [n.short for n in taan]

    def test_strips_a_parenthetical_octave_annotation_before_matching(self):
        raga = make_raga(aroh=["Sa(low)", "Re", "Ga", "Ma"], avroh=["Ma", "Ga", "Re", "Sa"])
        taan = generate_taan(raga)
        assert taan[0].short == "Sa"


class TestGetPhrase:
    def test_raises_for_an_unknown_phrase_type(self):
        with pytest.raises(ValueError, match="Unknown phrase_type"):
            get_phrase("Yaman", "not_a_real_type")

    def test_raises_for_an_unknown_raga(self):
        with pytest.raises(ValueError, match="Unknown raga"):
            get_phrase("NotARealRaga", "aroh")

    def test_returns_real_phrase_notes_for_a_known_raga_and_type(self):
        notes = get_phrase("Yaman", "aroh")
        assert len(notes) > 0
        assert all(n.sargam for n in notes)

    def test_returns_a_generated_taan_for_a_known_raga(self):
        notes = get_phrase("Yaman", "taan")
        assert len(notes) > 0
        assert len(notes) <= MAX_TAAN_NOTES
