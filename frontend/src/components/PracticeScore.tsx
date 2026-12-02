import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Crosshair } from "lucide-react";
import type { MatraGrid, RhythmInfo, SwarEvent, TaalDef } from "../types/analysis";
import { getTaalGrid } from "../services/api";
import { SwarGlyph } from "./SwarNotation";
import { findActiveEventIndex } from "../utils/activeNote";

const NO_TAAL = "__none__";

function nearestBeatIndex(beatTimes: number[], t: number): number {
  let best = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < beatTimes.length; i++) {
    const diff = Math.abs(beatTimes[i] - t);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  }
  return best;
}

interface Props {
  jobId: string;
  events: SwarEvent[];
  rhythm: RhythmInfo | null;
  knownTaals: TaalDef[];
  duration: number;
  currentTime: number;
  onSeek: (time: number) => void;
}

const PX_PER_SEC = 150;
const NOTE_ROW_HEIGHT = 56;
const MATRA_ROW_HEIGHT = 40;

export default function PracticeScore({ jobId, events, rhythm, knownTaals, duration, currentTime, onSeek }: Props) {
  const [taalName, setTaalName] = useState(rhythm ? knownTaals[0]?.name ?? "Teentaal" : NO_TAAL);
  const [samTime, setSamTime] = useState(rhythm?.beat_times?.[0] ?? 0);
  const [grid, setGrid] = useState<MatraGrid | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastAutoScrollTime = useRef(0);

  const showTaal = taalName !== NO_TAAL && !!rhythm;

  useEffect(() => {
    if (!showTaal) {
      setGrid(null);
      return;
    }
    let cancelled = false;
    getTaalGrid(jobId, taalName, samTime).then((g) => !cancelled && setGrid(g));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, taalName, samTime, showTaal]);

  // Keep the playhead in view while playing, without fighting a manual scroll:
  // only auto-scroll when the playhead would otherwise leave the visible window.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const playheadX = currentTime * PX_PER_SEC;
    const inView = playheadX >= el.scrollLeft + 40 && playheadX <= el.scrollLeft + el.clientWidth - 40;
    if (!inView && Math.abs(currentTime - lastAutoScrollTime.current) > 0.05) {
      el.scrollTo({ left: Math.max(0, playheadX - el.clientWidth * 0.3), behavior: "smooth" });
    }
    lastAutoScrollTime.current = currentTime;
  }, [currentTime]);

  const activeIdx = findActiveEventIndex(events, currentTime);
  const timelineWidth = Math.max(duration * PX_PER_SEC, 300);
  const timelineHeight = showTaal ? NOTE_ROW_HEIGHT + MATRA_ROW_HEIGHT : NOTE_ROW_HEIGHT;

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left + e.currentTarget.scrollLeft;
    onSeek(Math.max(0, x / PX_PER_SEC));
  };

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)]">Practice Score — swar{showTaal ? " + taal, synced" : ""}</h3>
        {rhythm && <span className="text-xs text-[var(--sarema-ivory-dim)]">{rhythm.tempo_bpm} BPM detected</span>}
      </div>
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-3">
        {showTaal
          ? "Every swar positioned at the exact moment it's sung, with the taal's matra cycle lined up underneath. Scroll or click anywhere on the timeline to jump there; the gold line tracks playback."
          : "Every swar positioned at the exact moment it's sung. Scroll or click anywhere on the timeline to jump there; the gold line tracks playback."}
      </p>

      <div className="flex items-center gap-3 mb-3 flex-wrap">
        <label className="text-xs text-[var(--sarema-ivory-dim)]">Taal</label>
        <select
          value={taalName}
          onChange={(e) => setTaalName(e.target.value)}
          className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1 text-sm text-[var(--sarema-ivory)]"
        >
          <option value={NO_TAAL}>No taal (just playhead)</option>
          {rhythm &&
            knownTaals.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name} ({t.matras} matras)
              </option>
            ))}
        </select>

        {!rhythm && (
          <span className="text-xs text-[var(--sarema-ivory-dim)]/70">
            Rhythm wasn't detected for this recording, so only "No taal" is available.
          </span>
        )}

        {showTaal && rhythm && (
          <>
            <label className="text-xs text-[var(--sarema-ivory-dim)] ml-3">Sam at</label>
            <div className="flex items-center gap-1 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-1 py-1">
              <button
                onClick={() => {
                  const i = nearestBeatIndex(rhythm.beat_times, samTime);
                  if (i > 0) setSamTime(rhythm.beat_times[i - 1]);
                }}
                className="p-0.5 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
                title="Previous beat"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="text-sm text-[var(--sarema-ivory)] tabular-nums w-14 text-center">{samTime.toFixed(2)}s</span>
              <button
                onClick={() => {
                  const i = nearestBeatIndex(rhythm.beat_times, samTime);
                  if (i < rhythm.beat_times.length - 1) setSamTime(rhythm.beat_times[i + 1]);
                }}
                className="p-0.5 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
                title="Next beat"
              >
                <ChevronRight size={14} />
              </button>
            </div>
            <button
              onClick={() => {
                const i = nearestBeatIndex(rhythm.beat_times, currentTime);
                setSamTime(rhythm.beat_times[i]);
              }}
              title="Set Sam to the beat nearest the current playhead"
              className="flex items-center gap-1 text-xs px-2 py-1 rounded border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-gold)] hover:text-[var(--sarema-gold)]"
            >
              <Crosshair size={12} /> Use playhead
            </button>
          </>
        )}
      </div>

      <div ref={scrollRef} className="overflow-x-auto rounded bg-[var(--sarema-surface-2)]">
        <div className="relative cursor-pointer" style={{ width: timelineWidth, height: timelineHeight }} onClick={handleTimelineClick}>
          {/* notation row */}
          <div className="absolute left-0 right-0 top-0" style={{ height: NOTE_ROW_HEIGHT }}>
            {events.map((e, i) => (
              <SwarGlyph
                key={i}
                e={e}
                active={i === activeIdx}
                size="xs"
                style={{ position: "absolute", left: e.start_time * PX_PER_SEC, top: 4 }}
              />
            ))}
          </div>

          {/* matra grid row */}
          {showTaal && (
            <div
              className="absolute left-0 right-0 border-t border-[var(--sarema-border)]"
              style={{ top: NOTE_ROW_HEIGHT, height: MATRA_ROW_HEIGHT }}
            >
              {grid?.grid.map((m, i) => (
                <div
                  key={i}
                  title={`Matra ${m.matra}${m.is_sam ? " (Sam)" : m.is_khali ? " (Khali)" : m.is_taali ? " (Taali)" : ""}`}
                  style={{ position: "absolute", left: m.time * PX_PER_SEC, top: 0, bottom: 0 }}
                  className={`w-px ${m.is_sam ? "bg-[var(--sarema-gold)] w-0.5" : m.is_khali ? "bg-[var(--sarema-danger)]/70" : "bg-[var(--sarema-ivory-dim)]/40"}`}
                >
                  <span
                    className={`absolute top-1 left-1 text-[10px] whitespace-nowrap ${
                      m.is_sam ? "text-[var(--sarema-gold)] font-semibold" : "text-[var(--sarema-ivory-dim)]"
                    }`}
                  >
                    {m.matra}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* playhead */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[var(--sarema-gold)] pointer-events-none z-10"
            style={{ left: currentTime * PX_PER_SEC }}
          />
        </div>
      </div>
      {showTaal && grid && (
        <p className="text-xs text-[var(--sarema-ivory-dim)] mt-2">
          {grid.matras_per_avartan} matras/avartan · taali at {grid.taali_matras.join(", ")} · khali at{" "}
          {grid.khali_matras.join(", ")}
        </p>
      )}
    </div>
  );
}
