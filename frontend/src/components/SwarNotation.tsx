import type { CSSProperties } from "react";
import type { SwarEvent } from "../types/analysis";
import { findActiveEventIndex } from "../utils/activeNote";
import { octaveNumber } from "../utils/pitch";

interface GlyphProps {
  e: SwarEvent;
  active?: boolean;
  size?: "xs" | "sm" | "lg";
  style?: CSSProperties;
}

const TEXT_SIZE: Record<string, string> = { lg: "text-xl", sm: "text-sm", xs: "text-[11px]" };
const SUB_SIZE: Record<string, string> = { lg: "text-xs", sm: "text-[10px]", xs: "text-[8px]" };
const DOT_SIZE: Record<string, string> = { lg: "text-[11px] h-2.5", sm: "text-[11px] h-2.5", xs: "text-[8px] h-1.5" };

/**
 * One swar glyph: sargam letters followed by the absolute saptak number
 * (e.g. "Ni3" — madhya saptak is 3, taar is 4, mandra is 2), plus a bullet
 * above for taar saptak / below for mandra saptak as a quick visual cue on
 * top of the number. Case follows a piano-key convention (see
 * music_theory.py): capital = natural position, lowercase = the
 * altered/"black key" position.
 */
export function SwarGlyph({ e, active, size = "lg", style }: GlyphProps) {
  const textSize = TEXT_SIZE[size];
  const subSize = SUB_SIZE[size];
  const dotSize = DOT_SIZE[size];
  return (
    <span
      style={style}
      title={`${e.sargam}${octaveNumber(e.octave)} (${e.octave_label}) · ${e.start_time.toFixed(2)}s–${e.end_time.toFixed(2)}s · ${e.stability}`}
      className={`relative inline-flex flex-col items-center leading-none rounded transition-colors ${
        size === "xs" ? "px-0" : "px-1"
      } ${
        active ? "bg-[var(--sarema-gold)]/30 text-[var(--sarema-gold)] ring-1 ring-[var(--sarema-gold)]/60 z-10" : "text-[var(--sarema-ivory)]"
      }`}
    >
      <span className={`block leading-none tracking-tighter ${dotSize} ${e.octave > 0 ? "opacity-100" : "opacity-0"}`}>
        {"•".repeat(Math.max(0, Math.min(e.octave, 2))) || "•"}
      </span>
      <span className={`${textSize} font-semibold whitespace-nowrap ${e.stability === "ornamented" ? "italic opacity-80" : ""}`}>
        {e.sargam}
        <sub className={`${subSize} font-normal not-italic opacity-70`}>{octaveNumber(e.octave)}</sub>
      </span>
      <span className={`block leading-none tracking-tighter ${dotSize} ${e.octave < 0 ? "opacity-100" : "opacity-0"}`}>
        {"•".repeat(Math.max(0, Math.min(-e.octave, 2))) || "•"}
      </span>
    </span>
  );
}

interface Props {
  events: SwarEvent[];
  activeTime?: number | null;
  size?: "xs" | "sm" | "lg";
}

export default function SwarNotation({ events, activeTime, size = "lg" }: Props) {
  const activeIdx = findActiveEventIndex(events, activeTime);
  return (
    <div className="flex flex-wrap items-end gap-x-1 gap-y-1 font-mono">
      {events.map((e, i) => (
        <SwarGlyph key={i} e={e} active={i === activeIdx} size={size} />
      ))}
    </div>
  );
}
