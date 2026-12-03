import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import TanpuraPlayer from "./TanpuraPlayer";
import TaalMetronome from "./TaalMetronome";
import CycleTimeline from "./CycleTimeline";
import PitchContourChart from "./PitchContourChart";
import PostSessionReflection from "./PostSessionReflection";
import { getTaals, detectTunerPitch } from "../services/api";
import { parseSargamPhrase } from "../utils/sargamPhrase";
import { fitAutomatic } from "../utils/rhythmEngine";
import { SWAR_SHORT_MAP } from "../utils/swarShorts";
import { noteNameToHz, NOTE_NAMES } from "../utils/pitch";
import { getRememberedSa } from "../utils/myTonic";
import type { ContourPoint, TaalDef } from "../types/analysis";
import type { PhraseItem } from "../utils/sargamPhrase";

const CHUNK_MS = 600;
const AVARTANS = 1;

function noteLabel(item: PhraseItem): string {
  if (!item.short) return "—";
  return SWAR_SHORT_MAP[item.short]?.letter ?? "?";
}

/**
 * Ch.40: a karaoke-style practice mode — play the drone and/or taal (the
 * app's own existing TanpuraPlayer/TaalMetronome widgets, started manually
 * by the learner so their own mix stays in full control) while recording
 * yourself, then see the pitch contour immediately, no separate analysis
 * wait. The contour is built live, chunk by chunk, the same way the Tuner
 * does — nothing is uploaded for this; it never leaves the device.
 */
export default function KaraokeRiyaz() {
  const initialSa = getRememberedSa();
  const [note, setNote] = useState("C");
  const [octave, setOctave] = useState(3);
  const [taals, setTaals] = useState<TaalDef[]>([]);
  const [taalName, setTaalName] = useState("");
  const [phraseText, setPhraseText] = useState("S R G M P D N S");
  const [recording, setRecording] = useState(false);
  const [contour, setContour] = useState<ContourPoint[]>([]);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const runningRef = useRef(false);
  const recordStartRef = useRef(0);
  const tonicHzRef = useRef(0);

  useEffect(() => {
    getTaals()
      .then((list) => {
        setTaals(list);
        const teentaal = list.find((t) => t.name === "Teentaal");
        setTaalName((teentaal ?? list[0])?.name ?? "");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load taals."));
  }, []);

  useEffect(() => {
    return () => {
      runningRef.current = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const tonicHz = noteNameToHz(note, octave);
  tonicHzRef.current = tonicHz;

  const taal = taals.find((t) => t.name === taalName);
  const parsed = parseSargamPhrase(phraseText);
  const fit = taal ? fitAutomatic(parsed.items, taal, AVARTANS) : null;

  function loopChunk(stream: MediaStream) {
    if (!runningRef.current) return;
    const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : undefined;
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const chunkStart = (performance.now() - recordStartRef.current) / 1000;
    recorder.onstop = async () => {
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      try {
        const reading = await detectTunerPitch(blob, tonicHzRef.current);
        if (runningRef.current) {
          setContour((c) => [
            ...c,
            { time: chunkStart, hz: reading.voiced ? reading.hz : null, cents_from_sa: reading.voiced ? reading.cents_from_sa : null },
          ]);
        }
      } catch {
        // one missed chunk isn't worth surfacing mid-recording
      }
      if (runningRef.current) loopChunk(stream);
    };
    recorder.start();
    window.setTimeout(() => {
      if (recorder.state !== "inactive") recorder.stop();
    }, CHUNK_MS);
  }

  const start = async () => {
    setError(null);
    setContour([]);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      runningRef.current = true;
      recordStartRef.current = performance.now();
      setRecording(true);
      loopChunk(stream);
    } catch {
      setError("Couldn't access the microphone — check your browser's permission for this site.");
    }
  };

  const stop = () => {
    runningRef.current = false;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setRecording(false);
  };

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5 space-y-5">
      <div>
        <h3 className="text-sm font-medium text-[var(--sarema-ivory)] mb-1">Karaoke Riyaz</h3>
        <p className="text-xs text-[var(--sarema-ivory-dim)]/70">
          Start the tanpura and/or taal below in whatever mix you like, write out the phrase you're following,
          then hit "Start recording" and sing along. Stop to see your pitch contour against the notation right
          away — nothing uploads anywhere; this all happens on your device.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <TanpuraPlayer />
        <TaalMetronome />
      </div>

      <div className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] p-4">
        <h4 className="text-sm text-[var(--sarema-ivory)] mb-2">Notation to follow</h4>
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <div>
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Your Sa</label>
            <div className="flex gap-1">
              <select value={note} onChange={(e) => setNote(e.target.value)} disabled={recording} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)] disabled:opacity-50">
                {NOTE_NAMES.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              <select value={octave} onChange={(e) => setOctave(parseInt(e.target.value, 10))} disabled={recording} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)] disabled:opacity-50">
                {[2, 3, 4].map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
              {initialSa != null && <span className="text-[10px] text-[var(--sarema-ivory-dim)] self-center">(remembered Sa: {initialSa.toFixed(1)} Hz)</span>}
            </div>
          </div>
          <div>
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Taal</label>
            <select value={taalName} onChange={(e) => setTaalName(e.target.value)} disabled={recording} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)] disabled:opacity-50">
              {taals.map((t) => (
                <option key={t.name} value={t.name}>{t.name} ({t.matras})</option>
              ))}
            </select>
          </div>
        </div>
        <textarea
          value={phraseText}
          onChange={(e) => setPhraseText(e.target.value)}
          disabled={recording}
          rows={2}
          className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-2.5 py-2 text-sm font-mono text-[var(--sarema-ivory)] disabled:opacity-70"
        />
        {fit && taal && (
          <CycleTimeline
            taal={taal}
            totalMatras={fit.matras.length}
            className="mt-3 p-3 rounded bg-[var(--sarema-bg)]/40 border border-[var(--sarema-border)]"
            renderContent={(mi) =>
              fit.matras[mi].items.map((it, ii) => (
                <span key={ii} className="text-xs font-semibold font-mono text-[var(--sarema-ivory)] px-0.5">
                  {noteLabel(it)}
                </span>
              ))
            }
          />
        )}
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={recording ? stop : start}
          className={
            recording
              ? "flex items-center gap-1.5 rounded bg-[var(--sarema-surface-2)] border border-[var(--sarema-border)] px-4 py-2 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)]"
              : "flex items-center gap-1.5 rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium"
          }
        >
          {recording ? (
            <>
              <Square size={14} /> Stop recording
            </>
          ) : (
            <>
              <Mic size={14} /> Start recording
            </>
          )}
        </button>
        {recording && <span className="text-xs text-red-400 flex items-center gap-1">● microphone is live</span>}
        {error && <span className="text-xs text-red-400">{error}</span>}
      </div>

      {!recording && contour.length > 0 && (
        <div>
          <p className="text-xs text-[var(--sarema-ivory-dim)] mb-2">
            Your pitch against the notation above — read it against the matra grid by eye; this chart doesn't
            auto-align to specific notes the way the full Analyze tool does.
          </p>
          <PitchContourChart contour={contour} />
          <div className="mt-3">
            <PostSessionReflection context="Karaoke Riyaz" />
          </div>
        </div>
      )}
    </div>
  );
}
