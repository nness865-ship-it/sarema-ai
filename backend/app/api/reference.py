"""Ch.51: reference-library endpoints that aren't tied to any course or
lesson - just curated facts a browsing or working musician can look up
directly."""

from fastapi import APIRouter

from app.llm.knowledge_base import get_chunks_by_heading

router = APIRouter()

FORM_HEADINGS = ["Khayal", "Dhrupad", "Thumri and lighter genres", "Tappa", "Instrumental performance"]


@router.get("/reference/forms")
def get_forms():
    """Short, sourced histories/descriptions of the major performance
    forms, pulled directly from the curated knowledge base (never
    LLM-generated) so provenance is exact."""
    chunks = get_chunks_by_heading("performance_structure", FORM_HEADINGS)
    by_heading = {c["heading"]: c for c in chunks}
    return [by_heading[h] for h in FORM_HEADINGS if h in by_heading]
