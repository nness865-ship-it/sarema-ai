from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import account, analysis, audio_stream, auth, content_flags, glossary, guru, lessons, lyrics, raga, reference, tuner, upload
from app.database.db import init_db
from app.utils.config import CORS_ORIGINS
from app.utils.logging import get_logger

logger = get_logger(__name__)

app = FastAPI(title="SaReMa AI", version="0.1.0", description="Hindustani classical music analysis API")
init_db()

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api", tags=["auth"])
app.include_router(account.router, prefix="/api", tags=["account"])
app.include_router(upload.router, prefix="/api", tags=["upload"])
app.include_router(analysis.router, prefix="/api", tags=["analysis"])
app.include_router(audio_stream.router, prefix="/api", tags=["audio"])
app.include_router(guru.router, prefix="/api", tags=["guru"])
app.include_router(tuner.router, prefix="/api", tags=["tuner"])
app.include_router(raga.router, prefix="/api", tags=["raga"])
app.include_router(glossary.router, prefix="/api", tags=["glossary"])
app.include_router(lyrics.router, prefix="/api", tags=["lyrics"])
app.include_router(lessons.router, prefix="/api", tags=["lessons"])
app.include_router(reference.router, prefix="/api", tags=["reference"])
app.include_router(content_flags.router, prefix="/api", tags=["content_flags"])


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "sarema-ai-backend"}
