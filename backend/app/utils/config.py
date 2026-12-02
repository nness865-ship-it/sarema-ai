"""Central configuration for paths, processing, and environment settings."""

import os
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent
STORAGE_DIR = BACKEND_ROOT / "storage"
UPLOADS_DIR = STORAGE_DIR / "uploads"
RESULTS_DIR = STORAGE_DIR / "results"
TRAINED_MODELS_DIR = BACKEND_ROOT / "trained_models"
DATASET_DIR = BACKEND_ROOT / "dataset"

for d in (UPLOADS_DIR, RESULTS_DIR, TRAINED_MODELS_DIR, DATASET_DIR):
    d.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTENSIONS = {".wav", ".mp3", ".flac", ".m4a", ".ogg", ".webm"}
MAX_UPLOAD_BYTES = int(os.environ.get("SAREMA_MAX_UPLOAD_MB", "300")) * 1024 * 1024

# DSP settings
TARGET_SR = 22050
HOP_LENGTH = 256
FRAME_LENGTH = 2048
# pYIN pitch range covers Hindustani vocal/instrumental tessitura (roughly C2-C6)
FMIN_HZ = 65.0
FMAX_HZ = 1200.0

# Long-recording segmentation (seconds) to bound memory use
SEGMENT_SECONDS = 60.0
SEGMENT_OVERLAP_SECONDS = 1.0

CORS_ORIGINS = os.environ.get("SAREMA_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")

# Accounts
DB_PATH = STORAGE_DIR / "app.db"
# A fixed dev default so restarting the server doesn't invalidate every
# session; set SAREMA_SECRET_KEY to a real random value before deploying
# anywhere this process isn't the only one who'll ever see it.
JWT_SECRET = os.environ.get("SAREMA_SECRET_KEY", "dev-only-insecure-secret-change-me")
JWT_ALGORITHM = "HS256"
JWT_EXPIRES_DAYS = 30
