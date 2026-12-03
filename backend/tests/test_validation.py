import asyncio

import pytest

from app.utils.config import MAX_UPLOAD_BYTES
from app.utils.validation import ValidationError, read_capped, validate_upload


class FakeUploadFile:
    """Minimal stand-in for fastapi.UploadFile - only the async .read()
    method read_capped actually calls."""

    def __init__(self, data: bytes):
        self._data = data

    async def read(self, n: int) -> bytes:
        chunk = self._data[:n]
        self._data = self._data[n:]
        return chunk


class TestValidateUpload:
    def test_accepts_a_well_formed_wav(self):
        header = b"RIFF" + b"\x00" * 4 + b"WAVE"
        validate_upload("take.wav", 1000, header)

    def test_rejects_an_unsupported_extension(self):
        with pytest.raises(ValidationError, match="Unsupported file type"):
            validate_upload("take.exe", 1000)

    def test_rejects_an_empty_file(self):
        with pytest.raises(ValidationError, match="empty"):
            validate_upload("take.wav", 0)

    def test_rejects_a_negative_size(self):
        with pytest.raises(ValidationError, match="empty"):
            validate_upload("take.wav", -5)

    def test_rejects_a_file_over_the_max_size(self):
        with pytest.raises(ValidationError, match="maximum allowed size"):
            validate_upload("take.wav", MAX_UPLOAD_BYTES + 1)

    def test_accepts_a_file_exactly_at_the_max_size(self):
        header = b"RIFF" + b"\x00" * 4 + b"WAVE"
        validate_upload("take.wav", MAX_UPLOAD_BYTES, header)

    def test_rejects_a_wav_extension_with_an_mp3_header_mislabeled_as_wav(self):
        mp3_header = b"ID3" + b"\x00" * 9
        with pytest.raises(ValidationError, match="don't look like a real"):
            validate_upload("take.wav", 1000, mp3_header)

    def test_rejects_a_file_with_no_recognizable_signature_at_all(self):
        with pytest.raises(ValidationError, match="don't look like a real"):
            validate_upload("take.wav", 1000, b"not an audio file header")

    def test_skips_signature_check_when_no_header_is_supplied(self):
        # Some callers (e.g. a size-only pre-check before the body is read)
        # legitimately have no header yet - this must not reject them.
        validate_upload("take.wav", 1000, b"")

    @pytest.mark.parametrize(
        "ext,header",
        [
            (".wav", b"RIFF\x00\x00\x00\x00WAVE"),
            (".flac", b"fLaC" + b"\x00" * 8),
            (".ogg", b"OggS" + b"\x00" * 8),
            (".m4a", b"\x00\x00\x00\x18ftypM4A "),
            (".mp3", b"ID3" + b"\x00" * 9),
            (".mp3", b"\xff\xfb\x90\x00"),
            (".webm", b"\x1a\x45\xdf\xa3" + b"\x00" * 8),
        ],
    )
    def test_accepts_every_supported_extension_with_its_real_signature(self, ext, header):
        validate_upload(f"take{ext}", 1000, header)

    def test_rejects_extension_case_insensitively_matched_but_still_checks_signature(self):
        header = b"RIFF" + b"\x00" * 4 + b"WAVE"
        validate_upload("Take.WAV", 1000, header)


class TestReadCapped:
    def test_reads_a_file_under_the_cap_fully(self):
        data = b"x" * 100
        result = asyncio.run(read_capped(FakeUploadFile(data), max_bytes=1000))
        assert result == data

    def test_accepts_a_file_exactly_at_the_cap(self):
        data = b"x" * 1000
        result = asyncio.run(read_capped(FakeUploadFile(data), max_bytes=1000))
        assert result == data

    def test_rejects_a_file_one_byte_over_the_cap(self):
        data = b"x" * 1001
        with pytest.raises(ValidationError, match="maximum allowed size"):
            asyncio.run(read_capped(FakeUploadFile(data), max_bytes=1000))
