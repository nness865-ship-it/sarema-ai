import { useEffect, useState } from "react";
import { Pencil } from "lucide-react";
import type { SwarEvent } from "../types/analysis";
import { octaveNumber } from "../utils/pitch";
import { SWAR_SHORT_DEFS } from "../utils/swarShorts";
import { correctSwar, getCorrections } from "../services/api";

interface Props {
  events: SwarEvent[];
  duration: number;
  onSeek: (time: number) => void;
  jobId?: string;
}

const SWAR_COLORS: Record<string, string> = {
  Sa: "#c9a24b",
  "Komal Re": "#8a6fae",
  "Shuddha Re": "#6f8fae",
  "Komal Ga": "#6fae8a",
  "Shuddha Ga": "#7fae6a",
  "Shuddha Ma": "#aeae6a",
  "Tivra Ma": "#ae8a6a",
  Pa: "#d9684c",
  "Komal Dha": "#ae6f9b",
  "Shuddha Dha": "#6f9bae",
  "Komal Ni": "#6fae9b",
  "Shuddha Ni": "#9bae6f",
};

/** Ch.38: confidence below this is called out plainly rather than shown
 * as if it were a normal reading — background instruments, noise, or an
 * uncertain tonic can all drag pYIN's per-note confidence down. */
const LOW_CONFIDENCE = 0.5;

export default function SwarTimeline({ events, duration, onSeek, jobId }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const [corrections, setCorrections] = useState<Record<number, string>>({});
  const [draftShort, setDraftShort] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setSelected(null);
    if (!jobId) {
      setCorrections({});
      return;
    }
    getCorrections(jobId).then((feedback) => {
      const map: Record<number, string> = {};
      for (const f of feedback) {
        if (f.type === "swar_correction" && typeof f.event_index === "number" && f.corrected_short) {
          map[f.event_index] = f.corrected_short;
        }
      }
      setCorrections(map);
    });
  }, [jobId]);

  if (duration <= 0) return null;

  const selectedEvent = selected !== null ? events[selected] : null;
  const lowConfidenceCount = events.filter((e) => e.confidence < LOW_CONFIDENCE).length;

  const openEditor = (i: number) => {
    setSelected(i);
    setDraftShort(corrections[i] ?? "");
  };

  const save = async () => {
    if (selected === null || !jobId || !draftShort) return;
    setSaving(true);
    setSaveError(null);
    try {
      await correctSwar(jobId, selected, draftShort);
      setCorrections((c) => ({ ...c, [selected]: draftShort }));
      setSelected(null);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Couldn't save this correction.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
      <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)] mb-1">Swar Timeline</h3>
      {lowConfidenceCount > 0 && (
        <p className="text-xs text-[var(--sarema-gold-soft)] mb-2">
          {lowConfidenceCount} note{lowConfidenceCount === 1 ? "" : "s"} below {Math.round(LOW_CONFIDENCE * 100)}%
          confidence (dimmer below) — treat those as unreliable, especially if there's background noise,
          instruments, or an uncertain Sa. Click any note to correct it if it's wrong.
        </p>
      )}
      <div className="relative h-16 rounded bg-[var(--sarema-surface-2)] overflow-hidden">
        {events.map((e, i) => {
          const left = (e.start_time / duration) * 100;
          const width = Math.max(0.3, ((e.end_time - e.start_time) / duration) * 100);
          const corrected = corrections[i];
          const swarLabel = corrected ? SWAR_SHORT_DEFS.find((s) => s.short === corrected)?.display ?? e.swar : e.swar;
          return (
            <button
              key={i}
              onClick={() => (jobId ? openEditor(i) : onSeek(e.start_time))}
              title={`${e.sargam}${octaveNumber(e.octave)} · ${e.swar} (${e.octave_label}) ${e.start_time.toFixed(2)}s–${e.end_time.toFixed(2)}s · conf ${(e.confidence * 100).toFixed(0)}%${corrected ? ` · corrected to ${swarLabel}` : ""}`}
              style={{
                left: `${left}%`,
                width: `${width}%`,
                backgroundColor: SWAR_COLORS[swarLabel] ?? SWAR_COLORS[e.swar] ?? "#8a8268",
                opacity: e.confidence < LOW_CONFIDENCE ? 0.35 : e.stability === "ornamented" ? 0.65 : 0.95,
                outline: corrected ? "1.5px dashed rgba(255,255,255,0.8)" : selected === i ? "1.5px solid rgba(255,255,255,0.6)" : "none",
                outlineOffset: "-1.5px",
              }}
              className="absolute top-0 bottom-0 border-r border-[var(--sarema-bg)]/40 hover:brightness-125 transition-[filter] cursor-pointer"
            />
          );
        })}
      </div>

      {selectedEvent && jobId && (
        <div className="mt-3 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] p-3 text-xs">
          <p className="text-[var(--sarema-ivory)] mb-2">
            Detected <strong>{selectedEvent.swar}</strong> at {selectedEvent.start_time.toFixed(2)}s, confidence{" "}
            {(selectedEvent.confidence * 100).toFixed(0)}%{corrections[selected!] ? " — already corrected" : ""}.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={draftShort}
              onChange={(e) => setDraftShort(e.target.value)}
              className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] px-2 py-1 text-[var(--sarema-ivory)]"
            >
              <option value="">— pick the correct swar —</option>
              {SWAR_SHORT_DEFS.map((s) => (
                <option key={s.short} value={s.short}>{s.display}</option>
              ))}
            </select>
            <button
              onClick={save}
              disabled={!draftShort || saving}
              className="flex items-center gap-1 rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-2.5 py-1 font-medium disabled:opacity-50"
            >
              <Pencil size={12} /> Save correction
            </button>
            <button onClick={() => onSeek(selectedEvent.start_time)} className="rounded border border-[var(--sarema-border)] px-2.5 py-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">
              Seek here
            </button>
            <button onClick={() => setSelected(null)} className="text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">
              Close
            </button>
          </div>
          {saveError && <p className="text-[var(--sarema-danger)] mt-2">{saveError}</p>}
          <p className="text-[var(--sarema-ivory-dim)]/70 mt-2">
            This corrects your own saved record of this take, not the detector itself — it won't change future
            analyses.
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-[var(--sarema-ivory-dim)]">
        {Object.entries(SWAR_COLORS).map(([swar, color]) => (
          <div key={swar} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: color }} />
            {swar}
          </div>
        ))}
      </div>
    </div>
  );
}
