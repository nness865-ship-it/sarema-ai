import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { detectTunerPitch } from "../services/api";
import { getRememberedSa, rememberSa } from "../utils/myTonic";
import { NOTE_NAMES, hzToNoteOctave, noteNameToHz } from "../utils/pitch";
import type { TunerReading } from "../types/analysis";

// How much mic audio to batch per reading. Short enough to feel live, long
// enough to give the shared pitch-detection core (pYIN, same as the
// recording-analysis tool) a stable window to work with.
const CHUNK_MS = 600;
// Half a semitone either side — nearest_swar never reports a deviation
// larger than this, since beyond it the *nearer* swar would be a different one.
const MAX_DEVIATION_CENTS = 50;

export default function Tuner() {
  const initial = (() => {
    const remembered = getRememberedSa();
    return remembered ? hzToNoteOctave(remembered) : { note: "C", octave: 3 };
  })();
  const [note, setNote] = useState(initial.note);
  const [octave, setOctave] = useState(initial.octave);
  const [listening, setListening] = useState(false);
  const [reading, setReading] = useState<TunerReading | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runningRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const tonicHzRef = useRef(0);

  const tonicHz = noteNameToHz(note, octave);
  useEffect(() => {
    tonicHzRef.current = tonicHz;
    rememberSa(tonicHz);
  }, [tonicHz]);

  useEffect(() => {
    return () => {
      runningRef.current = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function loopChunk(stream: MediaStream) {
    if (!runningRef.current) return;
    const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : undefined;
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = async () => {
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      try {
        const result = await detectTunerPitch(blob, tonicHzRef.current);
        if (runningRef.current) {
          setReading(result);
          setError(null);
        }
      } catch {
        if (runningRef.current) setError("Lost the connection to the listening service — still trying.");
      }
      if (runningRef.current) loopChunk(stream);
    };
    recorder.start();
    window.setTimeout(() => {
      if (recorder.state !== "inactive") recorder.stop();
    }, CHUNK_MS);
  }

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      runningRef.current = true;
      setListening(true);
      loopChunk(stream);
    } catch {
      setError("Couldn't access the microphone — check your browser's permission for this site.");
    }
  }

  function stop() {
    runningRef.current = false;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setListening(false);
    setReading(null);
  }

  const deviation = reading?.voiced ? Math.max(-MAX_DEVIATION_CENTS, Math.min(MAX_DEVIATION_CENTS, reading.deviation_cents)) : 0;
  const needlePercent = 50 + (deviation / MAX_DEVIATION_CENTS) * 50;
  const inTune = reading?.voiced && Math.abs(reading.deviation_cents) <= 10;

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)] mb-1">Tuner</h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)] mb-4">
        Sing or play a note near the mic and see how close it falls to the nearest swara relative to your Sa. Phone
        and laptop microphones aren't lab instruments — treat this as a rough guide for ear training, not a precise
        pitch measurement, and expect it to struggle with background noise or very soft singing.
      </p>

      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Your Sa</label>
          <select
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={listening}
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)] disabled:opacity-50"
          >
            {NOTE_NAMES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Octave</label>
          <select
            value={octave}
            onChange={(e) => setOctave(parseInt(e.target.value, 10))}
            disabled={listening}
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)] disabled:opacity-50"
          >
            {[2, 3, 4].map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs text-[var(--sarema-ivory-dim)]">{tonicHz.toFixed(1)} Hz</span>
      </div>

      <button
        onClick={listening ? stop : start}
        className={
          listening
            ? "flex items-center gap-1.5 rounded bg-[var(--sarema-surface-2)] border border-[var(--sarema-border)] px-3 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]"
            : "flex items-center gap-1.5 rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium hover:bg-[var(--sarema-gold-soft)]"
        }
      >
        {listening ? (
          <>
            <Square size={14} /> Stop listening
          </>
        ) : (
          <>
            <Mic size={14} /> Start listening
          </>
        )}
      </button>

      {error && <p className="text-xs text-red-400 mt-3">{error}</p>}

      {listening && (
        <div className="mt-5">
          {reading?.voiced ? (
            <>
              <div className="flex items-baseline gap-2 mb-2">
                <span className="text-3xl font-semibold text-[var(--sarema-ivory)]">{reading.sargam}</span>
                <span className="text-sm text-[var(--sarema-ivory-dim)]">
                  {reading.swar} · {reading.octave_label} saptak
                </span>
                <span className="text-xs text-[var(--sarema-ivory-dim)] ml-auto">
                  {reading.hz.toFixed(1)} Hz · {reading.deviation_cents > 0 ? "+" : ""}
                  {reading.deviation_cents.toFixed(0)} cents
                </span>
              </div>
              <div className="relative h-3 rounded-full bg-[var(--sarema-surface-2)] border border-[var(--sarema-border)] overflow-hidden">
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[var(--sarema-border)]" />
                <div
                  className={`absolute top-0 bottom-0 w-1.5 rounded-full ${inTune ? "bg-emerald-400" : "bg-[var(--sarema-gold)]"}`}
                  style={{ left: `calc(${needlePercent}% - 3px)` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-[var(--sarema-ivory-dim)] mt-1">
                <span>flat</span>
                <span>in tune</span>
                <span>sharp</span>
              </div>
              <p className="text-[10px] text-[var(--sarema-ivory-dim)] mt-2">
                Confidence {Math.round(reading.confidence * 100)}% — a quiet room and a steady, sustained note give
                the most reliable reading.
              </p>
            </>
          ) : (
            <p className="text-sm text-[var(--sarema-ivory-dim)]">Listening… sing or play a sustained note.</p>
          )}
        </div>
      )}
    </div>
  );
}
