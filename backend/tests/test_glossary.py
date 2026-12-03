from dataclasses import asdict

from app.analysis.glossary import GLOSSARY, GLOSSARY_BY_TERM


class TestGlossaryContentIntegrity:
    def test_every_term_is_unique_case_insensitively(self):
        terms = [g.term.lower() for g in GLOSSARY]
        assert len(terms) == len(set(terms))

    def test_every_entry_has_non_empty_short_and_deeper_text(self):
        for entry in GLOSSARY:
            assert entry.short.strip()
            assert entry.deeper.strip()

    def test_every_entry_lists_at_least_one_place_it_is_used(self):
        for entry in GLOSSARY:
            assert len(entry.used_in) > 0
            assert all(place.strip() for place in entry.used_in)


class TestGlossaryByTerm:
    def test_every_glossary_term_is_lookup_able_by_lowercase(self):
        for entry in GLOSSARY:
            assert GLOSSARY_BY_TERM[entry.term.lower()] is entry

    def test_has_exactly_one_entry_per_term(self):
        assert len(GLOSSARY_BY_TERM) == len(GLOSSARY)

    def test_an_unknown_term_is_not_present(self):
        assert "not-a-real-term" not in GLOSSARY_BY_TERM


class TestGlossaryApiShape:
    def test_every_entry_serializes_with_the_expected_keys(self):
        for entry in GLOSSARY:
            data = asdict(entry)
            assert set(data.keys()) == {"term", "short", "deeper", "used_in"}
