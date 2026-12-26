import { Play, Repeat } from "lucide-react";
import SwarNotation from "./SwarNotation";
import type { SectionSegment, SwarEvent, TaanCandidate } from "../types/analysis";

interface Props {
  taans: TaanCandidate[];
  sections: SectionSegment[];
  events: SwarEvent[];
  currentTime: number;
  onSeek: (time: number) => void;
  onPractice: (start: number, end: number) => void;
}

const SECTION_COLORS: Record<string, string> = {
  "alap-like": "#6f8fae",
  "composition-like": "#7fae6a",
  "taan-like": "#d9684c",
};

const SECTION_NOTE: Record<string, string> = {
  "alap-like": "Slow, sparse, unmetered — likely alap. Learn the phrase here before adding rhythm.",
  "composition-like": "Faster, rhythmically steady — likely the bandish/composition.",
  "taan-like": "Dense fast runs — likely a taan passage within this window.",
};

function eventsInRange(events: SwarEvent[], start: number, end: number): SwarEvent[] {
  return events.filter((e) => e.start_time >= start - 0.001 && e.start_time < end);
}

export default function TaanAndSections({ taans, sections, events, currentTime, onSeek, onPractice }: Props) {
  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
        <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)] mb-1">Taan Candidates — learn the exact swaras</h3>
        <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-3">
          Fast melodic passages flagged by note-rate heuristic (not a trained taan classifier). Dot above a swar = taar
          (upper) octave, dot below = mandra (lower) octave. Hit "Loop" to repeat just this phrase, slow it down with the
          speed control on the player above, and practice until it's muscle memory.
        </p>
        {taans.length === 0 ? (
          <p className="text-sm text-[var(--sarema-ivory-dim)]">No fast passages detected in this recording.</p>
        ) : (
          <ul className="space-y-3">
            {taans.map((t, i) => {
              const notes = eventsInRange(events, t.start_time, t.end_time);
              return (
                <li key={i} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <button
                      onClick={() => onSeek(t.start_time)}
                      className="flex items-center justify-center w-6 h-6 rounded-full bg-[var(--sarema-gold)]/20 text-[var(--sarema-gold)] hover:bg-[var(--sarema-gold)]/40 shrink-0"
                      title="Jump here"
                    >
                      <Play size={10} />
                    </button>
                    <span className="text-xs text-[var(--sarema-ivory-dim)] tabular-nums">
                      {t.start_time.toFixed(1)}s–{t.end_time.toFixed(1)}s
                    </span>
                    <span className="text-xs text-[var(--sarema-ivory-dim)]">
                      {t.note_count} notes · {t.notes_per_second}/s · {t.direction}
                    </span>
                    <button
                      onClick={() => onPractice(t.start_time, t.end_time)}
                      className="ml-auto flex items-center gap-1 text-xs px-2 py-1 rounded bg-[var(--sarema-gold)]/20 text-[var(--sarema-gold)] hover:bg-[var(--sarema-gold)]/40"
                    >
                      <Repeat size={11} /> Loop & practice
                    </button>
                  </div>
                  {notes.length > 0 ? (
                    <SwarNotation events={notes} activeTime={currentTime} />
                  ) : (
                    <span className="text-sm font-mono text-[var(--sarema-ivory)]">{t.swar_sequence.join(" ")}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
        <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)] mb-1">Section Overview — alap, composition, taan</h3>
        <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-3">
          Coarse note-density windowing (not a trained section-boundary model). Each window shows the actual swaras sung
          in it so you can learn the alap phrase-by-phrase before moving to the composition.
        </p>
        {sections.length === 0 ? (
          <p className="text-sm text-[var(--sarema-ivory-dim)]">No sections detected.</p>
        ) : (
          <ul className="space-y-3">
            {sections.map((s, i) => {
              const notes = eventsInRange(events, s.start_time, s.end_time);
              return (
                <li key={i} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] p-3">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: SECTION_COLORS[s.label] }} />
                    <button
                      onClick={() => onSeek(s.start_time)}
                      className="text-xs text-[var(--sarema-ivory-dim)] tabular-nums hover:text-[var(--sarema-gold)]"
                    >
                      {s.start_time.toFixed(0)}s–{s.end_time.toFixed(0)}s
                    </button>
                    <span className="text-[var(--sarema-ivory)] text-sm">{s.label}</span>
                    <span className="text-xs text-[var(--sarema-ivory-dim)]">{s.notes_per_second}/s</span>
                    <button
                      onClick={() => onPractice(s.start_time, s.end_time)}
                      className="ml-auto flex items-center gap-1 text-xs px-2 py-1 rounded bg-[var(--sarema-gold)]/20 text-[var(--sarema-gold)] hover:bg-[var(--sarema-gold)]/40"
                    >
                      <Repeat size={11} /> Loop & practice
                    </button>
                  </div>
                  <p className="text-[11px] text-[var(--sarema-ivory-dim)]/70 mb-2">{SECTION_NOTE[s.label]}</p>
                  {notes.length > 0 ? (
                    <SwarNotation events={notes} activeTime={currentTime} size="sm" />
                  ) : (
                    <span className="text-xs text-[var(--sarema-ivory-dim)]">No discrete swar events in this window.</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
