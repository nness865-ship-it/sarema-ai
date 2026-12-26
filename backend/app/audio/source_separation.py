"""Vocal/accompaniment separation using Demucs (pretrained htdemucs model).

This uses Demucs's publicly released pretrained weights — no training
happens here. Separation quality varies with recording conditions (heavy
tanpura/tabla bleed, mono recordings, low bitrate sources can all degrade
it), so callers must treat the vocal stem as an aid, not ground truth, and
the pipeline keeps the original mixed audio as the fallback analysis source
if separation fails or is unavailable.
"""

import importlib.util
import shutil
import sys
import subprocess
from pathlib import Path
from typing import Optional

from app.utils.config import RESULTS_DIR
from app.utils.logging import get_logger

logger = get_logger(__name__)

MODEL_NAME = "htdemucs"


class SeparationUnavailable(Exception):
    pass


def separate_vocals(job_id: str, audio_path: str) -> dict:
    """Runs demucs via its CLI entrypoint (python -m demucs) since the
    library API varies across versions; the CLI is the stable public
    interface. Returns paths to the vocal and accompaniment stems."""
    out_dir = RESULTS_DIR / job_id / "stems"
    out_dir.mkdir(parents=True, exist_ok=True)

    cmd = [
        sys.executable, "-m", "demucs",
        "--two-stems", "vocals",
        "-n", MODEL_NAME,
        # Demucs defaults to 1 random temporal shift ("equivariant
        # stabilization") per run, which is NOT reproducible — re-running the
        # exact same file can shift the separated audio by enough to flip
        # borderline downstream results (e.g. taan detection's note-rate
        # thresholds). --shifts 0 disables that randomness; verified this
        # gives bit-identical output across repeated runs at no speed cost.
        "--shifts", "0",
        "-o", str(out_dir),
        audio_path,
    ]
    logger.info("Running Demucs separation for job %s: %s", job_id, " ".join(cmd))
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=1800)
    except FileNotFoundError as exc:
        raise SeparationUnavailable("Demucs is not installed in this environment") from exc
    except subprocess.TimeoutExpired as exc:
        raise SeparationUnavailable("Demucs separation timed out") from exc

    if result.returncode != 0:
        logger.error("Demucs failed: %s", result.stderr[-2000:])
        raise SeparationUnavailable(f"Demucs separation failed: {result.stderr[-500:]}")

    stem_name = Path(audio_path).stem
    model_out_dir = out_dir / MODEL_NAME / stem_name
    vocals_path = model_out_dir / "vocals.wav"
    accompaniment_path = model_out_dir / "no_vocals.wav"

    if not vocals_path.exists() or not accompaniment_path.exists():
        raise SeparationUnavailable("Demucs ran but expected output stems were not found")

    return {
        "vocals_path": str(vocals_path),
        "accompaniment_path": str(accompaniment_path),
        "model": MODEL_NAME,
    }


def demucs_available() -> bool:
    # The engine's own interpreter (the venv), not whatever "python" is on PATH.
    return importlib.util.find_spec("demucs") is not None
