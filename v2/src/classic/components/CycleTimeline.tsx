import type { ReactNode, KeyboardEvent } from "react";
import type { TaalDef } from "../types/analysis";
import type { SlotRole } from "../utils/customTaals";

/** The one visual cycle timeline every tool that shows a taal cycle should
 * use (Ch.18) — matra/vibhag/sam/tali/khali on one strip, the current beat
 * highlighted as it plays. Previously TaalMetronome and PaltaTaalPlayer
 * each drew their own version of this; this is the unified replacement
 * flagged in the Phase 0 overlap review. */

export function matraRole(taal: TaalDef, matraNumber: number): SlotRole {
  if (matraNumber === 1) return "sam";
  if (taal.khali.includes(matraNumber)) return "khali";
  if (taal.taali.includes(matraNumber)) return "taali";
  return "none";
}

// Sam/taali/khali are never distinguished by color alone — each also gets
// its own badge glyph and a different border weight/shape, so the display
// still works for a colorblind learner.
function roleBadge(role: SlotRole): string {
  if (role === "sam") return "X";
  if (role === "taali") return "2";
  if (role === "khali") return "0";
  return "·";
}

function roleStyles(role: SlotRole): string {
  if (role === "sam") return "border-[var(--sarema-gold)] text-[var(--sarema-gold)]";
  if (role === "taali") return "border-[var(--sarema-ivory-dim)] text-[var(--sarema-ivory)]";
  if (role === "khali") return "border-[var(--sarema-danger)]/60 text-[var(--sarema-danger)] border-dashed";
  return "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)]";
}

export interface CycleTimelineProps {
  taal: TaalDef;
  /** Total matra slots to render — taal.matras for one avartan, or
   * taal.matras * avartans for a multi-cycle phrase. Defaults to one
   * avartan. */
  totalMatras?: number;
  /** 0-indexed matra currently sounding, or null/undefined for none. */
  currentIndex?: number | null;
  /** A second highlight ring, e.g. a learner's in-progress selection. */
  selectedIndex?: number | null;
  /** Present to make matras clickable/keyboard-activatable (Enter/Space) —
   * the keyboard-accessible alternative to dragging that Ch.18 calls for. */
  onMatraClick?: (index: number) => void;
  /** A secondary label under the matra number, e.g. a bol name. */
  labelForMatra?: (matraNumber: number, index: number) => string | undefined;
  /** Arbitrary content inside each cell — note spans, etc. */
  renderContent?: (index: number) => ReactNode;
  /** Compact view for small screens/overview use; the full, larger cells
   * otherwise (Ch.18 asks for both). */
  compact?: boolean;
  className?: string;
}

export default function CycleTimeline({
  taal,
  totalMatras,
  currentIndex,
  selectedIndex,
  onMatraClick,
  labelForMatra,
  renderContent,
  compact = false,
  className = "",
}: CycleTimelineProps) {
  const total = totalMatras ?? taal.matras;

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>, index: number) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onMatraClick?.(index);
    }
  };

  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      {Array.from({ length: total }, (_, i) => {
        const matraNumber = (i % taal.matras) + 1;
        const role = matraRole(taal, matraNumber);
        const isCurrent = currentIndex === i;
        const isSelected = selectedIndex === i;
        const label = labelForMatra?.(matraNumber, i);
        const interactive = !!onMatraClick;
        return (
          <div
            key={i}
            onClick={interactive ? () => onMatraClick!(i) : undefined}
            onKeyDown={interactive ? (e) => handleKeyDown(e, i) : undefined}
            role={interactive ? "button" : undefined}
            tabIndex={interactive ? 0 : undefined}
            title={label ? `Matra ${matraNumber}: ${label}` : `Matra ${matraNumber}`}
            className={`relative flex flex-col items-center justify-center rounded-lg border-2 transition-all ${
              compact ? "min-w-[2.25rem] min-h-[2.5rem] p-0.5" : "min-w-[3.25rem] min-h-[4rem] p-1"
            } ${roleStyles(role)} ${
              isCurrent ? "bg-[var(--sarema-gold)]/20 border-[var(--sarema-gold)] scale-105" : "bg-[var(--sarema-surface-2)]"
            } ${isSelected ? "ring-2 ring-[var(--sarema-gold)]/50" : ""} ${
              interactive ? "cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sarema-gold)]" : ""
            }`}
          >
            <span
              className={`absolute -top-1.5 -left-1.5 rounded-full font-bold flex items-center justify-center border bg-[var(--sarema-surface)] border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] ${
                compact ? "w-3.5 h-3.5 text-[7px]" : "w-4 h-4 text-[9px]"
              }`}
            >
              {roleBadge(role)}
            </span>
            <span className={`opacity-70 tabular-nums ${compact ? "text-[9px]" : "text-[10px] mb-0.5"}`}>{matraNumber}</span>
            {label && !compact && <span className="text-[9px] opacity-80 italic">{label}</span>}
            {renderContent && (
              <div className={`flex flex-wrap items-center justify-center gap-0.5 ${compact ? "max-w-[3rem]" : "max-w-[4.5rem]"}`}>
                {renderContent(i)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
