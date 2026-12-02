"""API for the music theory glossary (Ch.26)."""

from dataclasses import asdict

from fastapi import APIRouter

from app.analysis.glossary import GLOSSARY

router = APIRouter()


@router.get("/glossary")
def get_glossary():
    return [asdict(g) for g in GLOSSARY]
