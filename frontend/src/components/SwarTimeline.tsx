import type { SwarEvent } from "../types/analysis";
import { octaveNumber } from "../utils/pitch";

interface Props {
  events: SwarEvent[];
  duration: number;
  onSeek: (time: number) => void;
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

export default function SwarTimeline({ events, duration, onSeek }: Props) {
  if (duration <= 0) return null;

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
      <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)] mb-3">Swar Timeline</h3>
      <div className="relative h-16 rounded bg-[var(--sarema-surface-2)] overflow-hidden">
        {events.map((e, i) => {
          const left = (e.start_time / duration) * 100;
          const width = Math.max(0.3, ((e.end_time - e.start_time) / duration) * 100);
          return (
            <button
              key={i}
              onClick={() => onSeek(e.start_time)}
              title={`${e.sargam}${octaveNumber(e.octave)} · ${e.swar} (${e.octave_label}) ${e.start_time.toFixed(2)}s–${e.end_time.toFixed(2)}s · conf ${(e.confidence * 100).toFixed(0)}%`}
              style={{
                left: `${left}%`,
                width: `${width}%`,
                backgroundColor: SWAR_COLORS[e.swar] ?? "#8a8268",
                opacity: e.stability === "ornamented" ? 0.65 : 0.95,
              }}
              className="absolute top-0 bottom-0 border-r border-[var(--sarema-bg)]/40 hover:brightness-125 transition-[filter] cursor-pointer"
            />
          );
        })}
      </div>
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
