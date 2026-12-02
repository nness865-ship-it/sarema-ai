"""Tiny local retrieval over the curated knowledge/*.md files — no embeddings,
no external service, just keyword-overlap scoring. The corpus is small
(a handful of short topic documents) so this is plenty; it exists so the
local model answers general classical-music questions grounded in written
facts instead of improvising from its own (unreliable, 8B-model) memory.
"""

import re
from dataclasses import dataclass
from pathlib import Path

KNOWLEDGE_DIR = Path(__file__).resolve().parent / "knowledge"

_WORD_RE = re.compile(r"[a-zA-Z']+")
_STOPWORDS = {
    "the", "a", "an", "is", "are", "of", "in", "to", "and", "or", "for", "on", "with",
    "as", "by", "that", "this", "it", "its", "be", "was", "were", "at", "from", "which",
    "what", "how", "do", "does", "can", "tell", "me", "about", "explain", "i", "you",
}


@dataclass
class Chunk:
    source: str
    heading: str
    text: str


_chunks: list[Chunk] | None = None


def _stem(word: str) -> str:
    # Crude plural-stripping so "meends"/"ragas" match "meend"/"raga" — not a
    # real stemmer, just enough to stop simple plurals from missing matches.
    if len(word) > 4 and word.endswith("es"):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def _tokenize(text: str) -> list[str]:
    return [_stem(w.lower()) for w in _WORD_RE.findall(text) if w.lower() not in _STOPWORDS and len(w) > 1]


def _load_chunks() -> list[Chunk]:
    chunks: list[Chunk] = []
    for path in sorted(KNOWLEDGE_DIR.glob("*.md")):
        text = path.read_text()
        heading = "Overview"
        buf: list[str] = []
        for line in text.splitlines():
            if line.startswith("## "):
                if buf and "\n".join(buf).strip():
                    chunks.append(Chunk(source=path.stem, heading=heading, text="\n".join(buf).strip()))
                heading = line[3:].strip()
                buf = []
            elif line.startswith("# "):
                continue
            else:
                buf.append(line)
        if buf and "\n".join(buf).strip():
            chunks.append(Chunk(source=path.stem, heading=heading, text="\n".join(buf).strip()))
    return chunks


def _get_chunks() -> list[Chunk]:
    global _chunks
    if _chunks is None:
        _chunks = _load_chunks()
    return _chunks


def search_knowledge_base(query: str, top_k: int = 3) -> str:
    query_terms = set(_tokenize(query))
    if not query_terms:
        return "No results."

    scored: list[tuple[float, Chunk]] = []
    for chunk in _get_chunks():
        chunk_tokens = _tokenize(chunk.heading) * 3 + _tokenize(chunk.text)  # heading hits count more
        if not any(t in query_terms for t in chunk_tokens):
            continue
        # Term frequency of the query words in this chunk, normalized by chunk
        # size — rewards a chunk where the query term is a repeated, central
        # topic (like its own bullet point) over one that mentions it once in
        # passing inside a much longer, more general chunk.
        term_hits = sum(1 for t in chunk_tokens if t in query_terms)
        score = term_hits / (1 + len(chunk_tokens)) ** 0.5
        scored.append((score, chunk))

    scored.sort(key=lambda sc: -sc[0])
    top = scored[:top_k]
    if not top:
        return "No matching entries found in the knowledge base for that query."

    return "\n\n".join(f"[{c.source} / {c.heading}]\n{c.text}" for _, c in top)


def get_chunks_by_heading(source: str, headings: list[str]) -> list[dict]:
    """Ch.51: pulls specific, named sections out of a knowledge-base file
    for a browsable reference page - e.g. the named-genre sections of
    performance_structure.md - rather than relying on fuzzy search, since a
    reference page should show exactly the curated section asked for."""
    wanted = {h.lower() for h in headings}
    return [
        {"source": c.source, "heading": c.heading, "text": c.text}
        for c in _get_chunks()
        if c.source == source and c.heading.lower() in wanted
    ]
