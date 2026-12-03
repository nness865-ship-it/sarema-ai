import pytest

from app.llm import knowledge_base as kb
from app.llm.knowledge_base import Chunk, get_chunks_by_heading, search_knowledge_base


@pytest.fixture(autouse=True)
def fixed_chunks(monkeypatch):
    chunks = [
        Chunk(source="raga_theory", heading="Thaat (parent scale)", text="A thaat groups ragas by shared swars. Thaat is a classification tool."),
        Chunk(source="raga_theory", heading="Aroh, avroh, pakad", text="The aroh is the ascending movement. The pakad is a short characteristic phrase."),
        Chunk(source="performance_structure", heading="Khayal", text="Khayal is a major vocal genre with alap and bandish sections."),
        Chunk(source="performance_structure", heading="Dhrupad", text="Dhrupad is an older, austere vocal form with a slow alap."),
    ]
    monkeypatch.setattr(kb, "_chunks", chunks)
    yield chunks


class TestStemAndTokenize:
    def test_strips_a_simple_plural_s(self):
        assert kb._stem("ragas") == "raga"

    def test_strips_a_trailing_s_plural(self):
        assert kb._stem("meends") == "meend"

    def test_strips_an_es_plural(self):
        assert kb._stem("classes") == "class"

    def test_does_not_strip_a_double_s_ending(self):
        assert kb._stem("bass") == "bass"

    def test_leaves_a_short_word_untouched(self):
        assert kb._stem("as") == "as"

    def test_tokenize_lowercases_strips_stopwords_and_stems(self):
        tokens = kb._tokenize("What is a Raga? Tell me about Ragas and Thaats.")
        assert "raga" in tokens
        assert "thaat" in tokens
        assert "what" not in tokens
        assert "is" not in tokens
        assert "a" not in tokens

    def test_tokenize_drops_single_letter_tokens(self):
        tokens = kb._tokenize("I a b raga")
        assert "raga" in tokens
        assert "b" not in tokens


class TestSearchKnowledgeBase:
    def test_returns_no_results_message_for_a_query_with_only_stopwords(self):
        assert search_knowledge_base("what is the") == "No results."

    def test_returns_no_matching_entries_message_when_nothing_overlaps(self):
        result = search_knowledge_base("xenomorph zzzqqq")
        assert "No matching entries" in result

    def test_finds_a_chunk_matching_the_query_terms(self):
        result = search_knowledge_base("thaat")
        assert "Thaat (parent scale)" in result

    def test_a_heading_match_outranks_a_body_only_match(self):
        # "aroh" appears in a heading ("Aroh, avroh, pakad") and also only in
        # body text of another chunk nowhere - heading weighting (x3) should
        # put the heading-matching chunk first.
        result = search_knowledge_base("aroh")
        first_block = result.split("\n\n")[0]
        assert "Aroh, avroh, pakad" in first_block

    def test_respects_the_top_k_limit(self):
        result = search_knowledge_base("vocal", top_k=1)
        # both Khayal and Dhrupad chunks mention "vocal" - only 1 should appear
        assert result.count("[performance_structure") == 1

    def test_matches_a_plural_query_against_a_singular_term_in_the_text(self):
        result = search_knowledge_base("ragas")
        assert "Thaat (parent scale)" in result


class TestGetChunksByHeading:
    def test_returns_only_chunks_matching_the_given_source_and_headings(self):
        result = get_chunks_by_heading("performance_structure", ["Khayal"])
        assert len(result) == 1
        assert result[0]["heading"] == "Khayal"

    def test_matches_headings_case_insensitively(self):
        result = get_chunks_by_heading("performance_structure", ["khayal", "DHRUPAD"])
        headings = {c["heading"] for c in result}
        assert headings == {"Khayal", "Dhrupad"}

    def test_never_returns_chunks_from_a_different_source(self):
        result = get_chunks_by_heading("performance_structure", ["Thaat (parent scale)"])
        assert result == []

    def test_returns_an_empty_list_when_no_heading_matches(self):
        assert get_chunks_by_heading("performance_structure", ["Not A Real Heading"]) == []
