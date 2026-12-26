import { matraKind, vibhagMark, vibhagStarts, type Taal } from "@/core/music/taal";
import { noteDev, noteOctave, noteShort } from "@/core/music/ragas";
import type { Token } from "@/core/music/exercises";
import { cx } from "@/ui/kit";
import type { Grade } from "./store";

/** One swar in Bhatkhande style: dot below = mandra, dot above = taar, tick above = tivra Ma. */
export function Swar({ n, size = "md", dev = false }: { n: number; size?: "sm" | "md" | "lg" | "xl"; dev?: boolean }) {
  const o = noteOctave(n);
  const p = ((n % 12) + 12) % 12;
  const tivra = p === 6;
  const komal = p === 1 || p === 3 || p === 8 || p === 10;
  const letter = noteShort(n).toUpperCase();
  const fs = { sm: "text-[15px]", md: "text-[22px]", lg: "text-[30px]", xl: "text-[96px]" }[size];
  const dot = size === "xl" ? "h-3 w-3" : size === "lg" ? "h-1.5 w-1.5" : "h-1 w-1";
  return (
    <span className="relative inline-flex flex-col items-center leading-none">
      <span className={cx("flex justify-center", size === "xl" ? "h-5" : "h-1.5")}>
        {o > 0 && Array.from({ length: o }, (_, i) => <span key={i} className={cx("mx-px rounded-full bg-current", dot)} />)}
        {tivra && <span className={cx("bg-current", size === "xl" ? "h-6 w-[3px]" : "h-2 w-px")} />}
      </span>
      <span className={cx(dev ? "font-sans" : "font-mono", fs, komal && "underline decoration-1 underline-offset-[5px]")}>
        {dev ? noteDev(n) : letter}
      </span>
      <span className={cx("flex justify-center", size === "xl" ? "h-5" : "h-1.5")}>
        {o < 0 && Array.from({ length: -o }, (_, i) => <span key={i} className={cx("mx-px mt-0.5 rounded-full bg-current", dot)} />)}
      </span>
    </span>
  );
}

const VERDICT_STYLE: Record<Grade["verdict"], string> = {
  sur: "bg-sur",
  low: "bg-sky-400",
  high: "bg-besur",
  missed: "bg-fg-faint/40",
};

/**
 * A line laid out against the taal: notes grouped into beats, beats into
 * vibhags with their clap marks (× 2 0 3) and bar lines, the sounding note
 * lit, and each sung note marked in sur / low / high / missed.
 */
export function NotationLine({
  tokens,
  laya,
  taal,
  startMatra,
  active,
  grades,
  lineIndex,
  compact = false,
  hidden = false,
  onClick,
}: {
  tokens: Token[];
  laya: number;
  taal: Taal;
  startMatra: number;
  active: number;
  grades: Record<string, Grade>;
  lineIndex: number;
  compact?: boolean;
  /** memory mode: hide the notes you haven't sung yet */
  hidden?: boolean;
  onClick?: () => void;
}) {
  const beats = Math.ceil(tokens.length / laya);
  const starts = new Set(vibhagStarts(taal));
  const cells = Array.from({ length: beats }, (_, b) => {
    const matra = ((startMatra - 1 + b) % taal.matras) + 1;
    return { b, matra, toks: tokens.slice(b * laya, b * laya + laya) };
  });
  return (
    <div className={cx("flex flex-wrap items-end gap-y-5", onClick && "cursor-pointer")} onClick={onClick}>
      {cells.map(({ b, matra, toks }) => {
        const bar = starts.has(matra);
        const kind = matraKind(taal, matra);
        return (
          <div key={b} className="flex items-end">
            {bar && <span className={cx("mx-1.5 self-stretch border-l", matra === 1 ? "border-saffron/50" : "border-line-strong")} />}
            <div className="flex flex-col items-center">
              <div className={cx("flex items-end rounded-md px-1", laya > 1 && "border-b border-line", compact ? "gap-1" : "gap-2")}>
                {toks.map((t, j) => {
                  const i = b * laya + j;
                  const on = i === active;
                  const g = grades[`${lineIndex}:${i}`];
                  return (
                    <span key={j} className={cx("relative flex flex-col items-center rounded-md px-0.5 transition-colors duration-75", on ? "text-saffron" : t === null ? "text-fg-faint" : "text-fg")}>
                      {on && <span className="absolute -inset-x-1 -inset-y-1 -z-10 rounded-md bg-saffron/15" />}
                      {t === null ? (
                        <span className={cx("font-mono", compact ? "text-[15px]" : "text-[22px]")}>–</span>
                      ) : t === "rest" ? (
                        <span className={cx("font-mono text-fg-faint/50", compact ? "text-[15px]" : "text-[22px]")}>·</span>
                      ) : hidden && !g && !on ? (
                        <span className={cx("font-mono text-fg-faint", compact ? "text-[15px]" : "text-[22px]")}>?</span>
                      ) : (
                        <Swar n={t} size={compact ? "sm" : "md"} />
                      )}
                      <span className={cx("mt-1 h-1.5 w-1.5 rounded-full", g ? VERDICT_STYLE[g.verdict] : "bg-transparent")} title={g ? `${g.verdict}${g.verdict !== "missed" ? ` (${g.cents > 0 ? "+" : ""}${g.cents}¢)` : ""}` : undefined} />
                    </span>
                  );
                })}
              </div>
              <span className={cx("mt-1 h-3 font-mono text-[10px]", matra === 1 ? "text-saffron" : kind === "khali" ? "text-fg-dim" : "text-fg-faint")}>
                {bar ? vibhagMark(taal, matra) : ""}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
