"""Phase 1+2 analysis pipeline orchestration: load -> (optional separation)
-> pitch track -> tonic -> swar transcription -> raga candidates -> rhythm
(tempo/beats) -> taan candidates -> section segmentation.

Everything here is either real DSP (librosa pitch/onset/beat tracking),
rule-based/knowledge-based matching (raga, taan, sections — all disclosed as
heuristics, not trained classifiers), or a genuinely pretrained model used
as-is (Demucs for separation). Nothing fabricates a result: unavailable
stages report why, every ranked list carries the evidence behind it, and nothing
claims a calibrated confidence it cannot back up.
"""

from dataclasses import asdict
from typing import Optional

from app.analysis.raga_identification import identify_raga
from app.analysis.section_detection import detect_sections
from app.analysis.swar_transcription import swar_distribution, transcribe_swars
from app.analysis.taan_detection import detect_taans
from app.audio.pitch_detection import track_pitch
from app.audio.preprocessing import load_audio
from app.audio.rhythm_detection import detect_tempo_and_beats
from app.audio.source_separation import SeparationUnavailable, separate_vocals
from app.audio.tonic_detection import detect_tonic
from app.database.repository import update_job
from app.utils.logging import get_logger

logger = get_logger(__name__)


def run_analysis(job_id: str, file_path: str, manual_tonic_hz: Optional[float] = None) -> None:
    try:
        update_job(job_id, status="processing", stage="loading_audio", progress=0.05)
        audio = load_audio(file_path)

        # Pitch/tonic/swar analysis needs the isolated voice, not the full mix:
        # a tanpura drone and harmonium/tabla accompaniment produce a very
        # strong, stable low-frequency periodicity that can out-compete the
        # singer's own fundamental in a monophonic pitch tracker, pulling the
        # whole analysis onto the wrong octave/pitch-class. Separating first
        # and tracking pitch on the vocal stem avoids that. Rhythm detection
        # still uses the original mix, since the percussion it needs to track
        # is exactly what separation removes.
        pitch_source = audio
        # The tanpura is the most reliable witness to Sa, so tonic detection
        # also listens to the accompaniment: the separated stem when we have
        # it, otherwise the full mix (where only the gaps between the
        # singer's phrases are used, so the voice can't pose as a drone).
        drone_source = audio
        drone_is_stem = False
        separation_payload = None
        update_job(job_id, stage="separating_vocals", progress=0.12)
        try:
            stems = separate_vocals(job_id, file_path)
            pitch_source = load_audio(stems["vocals_path"])
            try:
                drone_source = load_audio(stems["accompaniment_path"])
                drone_is_stem = True
            except Exception as exc:  # noqa: BLE001 — the full mix still works for drone evidence
                logger.warning("Could not load accompaniment stem for job %s, using full mix for drone: %s", job_id, exc)
            separation_payload = stems
            update_job(
                job_id,
                separation_status="completed",
                vocals_path=stems["vocals_path"],
                accompaniment_path=stems["accompaniment_path"],
            )
        except SeparationUnavailable as exc:
            logger.warning("Vocal separation unavailable for job %s, analyzing full mix: %s", job_id, exc)
            update_job(job_id, separation_status="failed", separation_error=str(exc))

        update_job(job_id, stage="tracking_pitch", progress=0.2)
        pitch_track = track_pitch(pitch_source.y, pitch_source.sr)

        if manual_tonic_hz and manual_tonic_hz > 0:
            tonic_hz = manual_tonic_hz
            tonic_result = detect_tonic(
                pitch_track,
                drone_y=drone_source.y,
                drone_sr=drone_source.sr,
                drone_is_accompaniment_stem=drone_is_stem,
            )
            tonic_payload = {
                "detected_hz": round(tonic_hz, 2),
                "confidence": 1.0,
                "method": "manual-override",
                "candidates": [asdict(c) for c in tonic_result.candidates],
            }
        else:
            update_job(job_id, stage="detecting_tonic", progress=0.35)
            tonic_result = detect_tonic(
                pitch_track,
                drone_y=drone_source.y,
                drone_sr=drone_source.sr,
                drone_is_accompaniment_stem=drone_is_stem,
            )
            if tonic_result.detected_hz <= 0:
                raise RuntimeError(
                    "Could not estimate a tonic — the recording may have too little "
                    "voiced/sustained pitch content. Try manual tonic selection."
                )
            tonic_hz = tonic_result.detected_hz
            tonic_payload = {
                "detected_hz": tonic_result.detected_hz,
                "confidence": tonic_result.confidence,
                "method": tonic_result.method,
                "candidates": [asdict(c) for c in tonic_result.candidates],
            }

        update_job(job_id, stage="transcribing_swars", progress=0.5)
        transcription = transcribe_swars(pitch_track, tonic_hz)

        update_job(job_id, stage="identifying_raga", progress=0.65)
        raga_candidates = identify_raga(transcription.events)

        update_job(job_id, stage="analyzing_rhythm", progress=0.75)
        try:
            rhythm = detect_tempo_and_beats(audio.y, audio.sr)
            rhythm_payload = asdict(rhythm)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Rhythm detection failed for job %s: %s", job_id, exc)
            rhythm_payload = None

        update_job(job_id, stage="detecting_taans", progress=0.85)
        taan_candidates = detect_taans(transcription.events)

        update_job(job_id, stage="detecting_sections", progress=0.92)
        sections = detect_sections(transcription.events, audio.duration_seconds)

        update_job(job_id, stage="finalizing", progress=0.97)
        result = {
            "audio": {
                "duration_seconds": round(audio.duration_seconds, 2),
                "original_sample_rate": audio.original_sr,
                "original_channels": audio.original_channels,
                "analysis_sample_rate": audio.sr,
            },
            "pitch_analysis_source": "vocals" if separation_payload else "full_mix",
            "tonic": tonic_payload,
            "swar_events": [asdict(e) for e in transcription.events],
            "pitch_contour": [asdict(p) for p in transcription.contour],
            "swar_distribution": swar_distribution(transcription.events),
            "raga_candidates": [asdict(c) for c in raga_candidates],
            "rhythm": rhythm_payload,
            "known_taals": _known_taals_payload(),
            "taan_candidates": [asdict(t) for t in taan_candidates],
            "sections": [asdict(s) for s in sections],
            "experimental_modules": {
                "source_separation": {
                    "status": "available" if separation_payload else "unavailable",
                    "reason": (
                        "Demucs (pretrained) ran automatically before pitch analysis — tonic/swar/raga/taan all use "
                        "the isolated vocal stem, not the full mix, so tanpura/tabla/harmonium don't bias pitch "
                        "tracking. Toggle Original/Vocals/Accompaniment below to listen to either stem."
                        if separation_payload
                        else "Demucs separation failed or is unavailable, so pitch/tonic/swar analysis fell back to "
                        "the full mix — accompaniment (tanpura/tabla/harmonium) can bias tonic detection in that case."
                    ),
                },
                "raga_identification": {
                    "status": "heuristic",
                    "reason": "Rule-based match against a 16-raga knowledge base (scale/vadi/samvadi overlap), not a trained classifier.",
                },
                "taan_detection": {
                    "status": "heuristic",
                    "reason": "Flags fast note-rate passages by rule, not a trained taan classifier; does not distinguish taan types.",
                },
                "taal_analysis": {
                    "status": "partial",
                    "reason": "Tempo/beats are detected automatically; taal identity itself is user-selected, not auto-classified.",
                },
                "section_detection": {
                    "status": "heuristic",
                    "reason": "Coarse alap/composition/taan windowing from note density, not a trained section-boundary model.",
                },
            },
        }
        update_job(job_id, status="completed", stage="completed", progress=1.0, result=result)
        logger.info("Analysis job %s completed", job_id)
    except Exception as exc:  # noqa: BLE001
        logger.exception("Analysis job %s failed", job_id)
        update_job(job_id, status="failed", stage="failed", error=str(exc), progress=1.0)


def _known_taals_payload() -> list[dict]:
    from app.audio.rhythm_detection import KNOWN_TAALS

    return [asdict(t) for t in KNOWN_TAALS.values()]
