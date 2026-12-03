from pathlib import Path

from fastapi import UploadFile

from app.utils.config import ALLOWED_EXTENSIONS, MAX_UPLOAD_BYTES


class ValidationError(Exception):
    pass


async def read_capped(file: UploadFile, max_bytes: int) -> bytes:
    """Ch.57: reads at most max_bytes+1 so a hostile client can't exhaust
    memory/disk by posting an enormous body to an endpoint with no separate
    size check of its own (the short-lived tuner/evaluate/image uploads)."""
    contents = await file.read(max_bytes + 1)
    if len(contents) > max_bytes:
        raise ValidationError(f"File exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB.")
    return contents


# Ch.57: an uploaded file is untrusted input — the extension alone is just
# what the sender named it, so this checks the actual bytes against each
# format's real file signature before anything downstream (the analysis
# pipeline, ffmpeg, etc.) is handed the file.
def _signature_matches(ext: str, header: bytes) -> bool:
    if ext == ".wav":
        return header[:4] == b"RIFF" and header[8:12] == b"WAVE"
    if ext == ".flac":
        return header[:4] == b"fLaC"
    if ext == ".ogg":
        return header[:4] == b"OggS"
    if ext == ".m4a":
        return header[4:8] == b"ftyp"
    if ext == ".mp3":
        return header[:3] == b"ID3" or header[:2] in (b"\xff\xfb", b"\xff\xf3", b"\xff\xf2")
    if ext == ".webm":
        return header[:4] == b"\x1a\x45\xdf\xa3"
    return False


def validate_upload(filename: str, size_bytes: int, header: bytes = b"") -> None:
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValidationError(
            f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
        )
    if size_bytes <= 0:
        raise ValidationError("Uploaded file is empty.")
    if size_bytes > MAX_UPLOAD_BYTES:
        max_mb = MAX_UPLOAD_BYTES // (1024 * 1024)
        raise ValidationError(f"File exceeds maximum allowed size of {max_mb} MB.")
    if header and not _signature_matches(ext, header):
        raise ValidationError(
            f"This file's contents don't look like a real {ext} audio file — it may be mislabeled or corrupted."
        )
