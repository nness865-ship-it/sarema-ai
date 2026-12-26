import { useEffect, useState } from "react";
import { ChevronRight, X } from "lucide-react";
import { cx } from "@/ui/kit";
import { useRoutines } from "./routines";

/** Shown on top of Riyaz while a routine runs: part n of m, time left, next part. */
export function RoutineBar() {
  const { running, goStep, end } = useRoutines();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  if (!running) return null;
  const { routine, step, stepStarted } = running;
  const s = routine.steps[step];
  const left = Math.max(0, s.minutes * 60 - Math.floor((Date.now() - stepStarted) / 1000));
  const done = left === 0;
  return (
    <div className="mb-4 rounded-2xl border border-saffron/30 bg-saffron/[0.06] px-4 py-2.5">
    <div className="flex items-center gap-4">
      <div className="flex gap-1">
        {routine.steps.map((_, i) => (
          <button key={i} onClick={() => goStep(i)} className={cx("h-1.5 w-6 rounded-full", i < step ? "bg-saffron" : i === step ? "bg-saffron/60" : "bg-ink-4")} aria-label={`Part ${i + 1}`} />
        ))}
      </div>
      <div className="min-w-0 flex-1 text-[13px]">
        <span className="text-fg-faint">{routine.title} · part {step + 1}/{routine.steps.length} · </span>
        <span className="text-fg">{s.title}</span>
      </div>
      <span className={cx("font-mono text-[13px] tabular-nums", done ? "text-saffron" : "text-fg-dim")}>
        {done ? "time's up" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}
      </span>
      <button onClick={() => goStep(step + 1)} className={cx("flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-medium", done ? "bg-saffron text-ink" : "border border-line-strong text-fg hover:bg-ink-3")}>
        {step + 1 === routine.steps.length ? (routine.returnTo ? "Back to lesson" : "Finish") : "Next part"} <ChevronRight size={13} />
      </button>
      <button onClick={end} className="text-fg-faint hover:text-fg" aria-label="Stop routine"><X size={15} /></button>
    </div>
    {s.how && <p className="mt-2 border-t border-saffron/15 pt-2 text-[12.5px] leading-relaxed text-fg-dim">{s.how}</p>}
    </div>
  );
}
