import { useEffect, useState } from "react";
import { ChevronRight, Flame, Play, Plus, Trash2 } from "lucide-react";
import { streak, week } from "@/core/practiceLog";
import { useRiyaz } from "@/features/riyaz/store";
import { cx } from "@/ui/kit";
import ReviewPage from "@/classic/pages/ReviewPage";
import WeeklyReview from "@/classic/pages/WeeklyReview";
import PerformancePrep from "@/classic/pages/PerformancePrep";
import { READY_MADE, minutesOf, useRoutines, type Routine, type Step } from "./routines";

const FILTERS = ["All", "Intense", "Voice", "Gharana", "Raga", "Sur", "Laya", "Alankars", "Morning", "Evening", "Short"];

function useLog() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const h = () => setN((x) => x + 1);
    window.addEventListener("sarema:practice-logged", h);
    return () => window.removeEventListener("sarema:practice-logged", h);
  }, []);
  return { week: week(), streak: streak(), n };
}

function Streak() {
  const { week: w, streak: s } = useLog();
  const today = w[w.length - 1].minutes;
  return (
    <div className="flex items-center gap-6 rounded-2xl border border-line bg-ink-1/80 p-5">
      <div className="relative grid h-20 w-20 shrink-0 place-items-center">
        <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90">
          <circle cx="40" cy="40" r="34" fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth="6" />
          <circle cx="40" cy="40" r="34" fill="none" stroke="#ff9d3c" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${Math.min(1, today / 20) * 213.6} 213.6`} />
        </svg>
        <div className="text-center"><div className="font-mono text-[20px]">{today}</div><div className="text-[9px] uppercase tracking-[0.12em] text-fg-faint">min today</div></div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-[15px]"><Flame size={16} className={s ? "text-saffron" : "text-fg-faint"} /> {s ? `${s}-day streak` : "No streak yet"}</div>
        <div className="mt-1 text-[12px] text-fg-faint">{today >= 5 ? "Today counts. Keep it going tomorrow." : "Five minutes of riyaz today makes it a riyaz day."}</div>
        <div className="mt-3 flex gap-2">
          {w.map((d, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <div className="flex h-10 w-3 items-end overflow-hidden rounded-full bg-ink-3"><div className={cx("w-full rounded-full", d.minutes >= 5 ? "bg-saffron" : "bg-saffron/40")} style={{ height: `${Math.min(100, (d.minutes / 30) * 100)}%` }} /></div>
              <span className={cx("text-[10px]", d.today ? "text-fg" : "text-fg-faint")}>{d.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RoutineRow({ r, onDelete }: { r: Routine; onDelete?: () => void }) {
  const start = useRoutines((s) => s.start);
  const [open, setOpen] = useState(false);
  return (
    <div className={cx("group rounded-xl border bg-ink-1/70 transition-colors", open ? "border-line-strong" : "border-line hover:border-line-strong")}>
      <div className="flex items-center gap-3 px-4 py-3">
        <button onClick={() => start(r)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-fg text-ink group-hover:bg-saffron" aria-label={`Start ${r.title}`}><Play size={13} className="ml-0.5" /></button>
        <button onClick={() => setOpen((v) => !v)} className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-2 text-[14px] text-fg">
            {r.title}
            {r.level && <span className={cx("rounded-full px-1.5 py-px text-[10px]", r.level === "Advanced" ? "bg-besur/15 text-besur" : r.level === "Intermediate" ? "bg-saffron/15 text-saffron" : "bg-sur/15 text-sur")}>{r.level}</span>}
          </div>
          <div className="truncate text-[12px] text-fg-faint">{r.desc} · {r.steps.length} parts · {minutesOf(r)} min</div>
        </button>
        {onDelete && <button onClick={onDelete} className="text-fg-faint opacity-0 hover:text-besur group-hover:opacity-100" aria-label="Delete routine"><Trash2 size={14} /></button>}
        <button onClick={() => setOpen((v) => !v)} aria-label={open ? "Hide parts" : "Show parts"} className="text-fg-faint hover:text-fg">
          <ChevronRight size={15} className={cx("transition-transform", open && "rotate-90")} />
        </button>
      </div>
      {open && (
        <div className="border-t border-line px-4 pb-4 pt-3">
          {r.basis && <p className="mb-3 text-[12px] italic leading-relaxed text-fg-dim">{r.basis}</p>}
          <ol className="space-y-2.5">
            {r.steps.map((s, i) => (
              <li key={i} className="grid grid-cols-[22px_1fr_auto] gap-x-2 text-[13px]">
                <span className="font-mono text-[11px] leading-5 text-fg-faint">{i + 1}</span>
                <div>
                  <div className="text-fg">{s.title}{s.ragaId && <span className="text-fg-faint"> · {s.ragaId.replace(/-/g, " ")}</span>}</div>
                  {s.how && <div className="mt-0.5 text-[12px] leading-relaxed text-fg-faint">{s.how}</div>}
                </div>
                <span className="font-mono text-[11px] leading-5 text-fg-faint">{s.minutes}′</span>
              </li>
            ))}
          </ol>
          <button onClick={() => start(r)} className="mt-4 flex items-center gap-1.5 rounded-full bg-saffron px-4 py-1.5 text-[12px] font-medium text-ink"><Play size={12} /> Start · {minutesOf(r)} min</button>
        </div>
      )}
    </div>
  );
}

function Builder({ onDone }: { onDone: () => void }) {
  const { exercises, raga, ragaId } = useRiyaz();
  const save = useRoutines((s) => s.saveCustom);
  const [title, setTitle] = useState("");
  const [steps, setSteps] = useState<Step[]>([]);
  const [pick, setPick] = useState(exercises[0]?.id ?? "");
  const [mins, setMins] = useState(2);
  const sel = "h-9 rounded-lg border border-line bg-ink-2 px-3 text-[13px] text-fg outline-none";
  return (
    <div className="space-y-3 rounded-2xl border border-saffron/30 bg-ink-1/80 p-5">
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Routine name" className={cx(sel, "w-full")} />
      <div className="flex flex-wrap gap-2">
        <select value={pick} onChange={(e) => setPick(e.target.value)} className={cx(sel, "flex-1")}>
          {exercises.map((e) => <option key={e.id} value={e.id}>{e.title} ({e.group === "raga" ? "palta" : e.group})</option>)}
        </select>
        <select value={mins} onChange={(e) => setMins(Number(e.target.value))} className={sel}>{[1, 2, 3, 5, 8, 10].map((m) => <option key={m} value={m}>{m} min</option>)}</select>
        <button onClick={() => { const ex = exercises.find((e) => e.id === pick); if (ex) setSteps([...steps, { title: ex.title, exerciseId: ex.id, minutes: mins, ragaId }]); }} className="flex h-9 items-center gap-1 rounded-lg border border-line-strong px-3 text-[13px] text-fg hover:bg-ink-3"><Plus size={13} /> Add</button>
      </div>
      <p className="text-[11px] text-fg-faint">Parts come from {raga.name}; change the raga in Riyaz to add parts from another.</p>
      <ol className="space-y-1">
        {steps.map((s, i) => (
          <li key={i} className="flex items-center justify-between rounded-lg bg-ink-2 px-3 py-1.5 text-[13px]">
            <span>{i + 1}. {s.title} <span className="text-fg-faint">· {s.minutes} min</span></span>
            <button onClick={() => setSteps(steps.filter((_, j) => j !== i))} className="text-fg-faint hover:text-besur"><Trash2 size={12} /></button>
          </li>
        ))}
      </ol>
      <div className="flex gap-2">
        <button disabled={!title.trim() || !steps.length} onClick={() => { save({ id: crypto.randomUUID(), title: title.trim(), desc: `${raga.name}, your own`, tags: [], steps }); onDone(); }} className="h-9 rounded-full bg-fg px-5 text-[13px] font-medium text-ink disabled:opacity-40">Save routine</button>
        <button onClick={onDone} className="h-9 rounded-full px-4 text-[13px] text-fg-dim hover:text-fg">Cancel</button>
      </div>
    </div>
  );
}

/** Riyaz → Routines: ready-made and your own. */
export function RoutinesList() {
  const [filter, setFilter] = useState("All");
  const [building, setBuilding] = useState(false);
  const { custom, deleteCustom } = useRoutines();
  const hour = new Date().getHours();
  const suggested = READY_MADE.find((r) => r.id === (hour < 11 ? "morning" : hour >= 17 ? "yaman" : "five"))!;
  const list = READY_MADE.filter((r) => filter === "All" || r.tags.includes(filter));

  return (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-6">
            <div>
              <div className="mb-2 text-[12px] text-fg-faint">Suggested for this time of day</div>
              <RoutineRow r={suggested} />
            </div>
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] text-fg-faint">Ready-made</span>
                <div className="flex flex-wrap gap-1">
                  {FILTERS.map((f) => <button key={f} onClick={() => setFilter(f)} className={cx("rounded-full px-2.5 py-1 text-[11.5px]", filter === f ? "bg-saffron text-ink" : "text-fg-dim hover:bg-ink-3")}>{f}</button>)}
                </div>
              </div>
              <div className="grid items-start gap-2 md:grid-cols-2">{list.map((r) => <RoutineRow key={r.id} r={r} />)}</div>
            </div>
          </div>
          <div className="space-y-6">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[12px] text-fg-faint">Your routines</span>
                {!building && <button onClick={() => setBuilding(true)} className="flex items-center gap-1 text-[12px] text-saffron hover:underline"><Plus size={12} /> New routine</button>}
              </div>
              {building ? <Builder onDone={() => setBuilding(false)} /> : custom.length ? (
                <div className="grid gap-2">{custom.map((r) => <RoutineRow key={r.id} r={r} onDelete={() => deleteCustom(r.id)} />)}</div>
              ) : (
                <p className="rounded-xl border border-dashed border-line p-4 text-[13px] text-fg-faint">Put a few exercises in order and run them like a lesson.</p>
              )}
            </div>
          </div>
        </div>
  );
}

/** Riyaz → Progress: streak, weekly review, review queue and performance prep. */
export function ProgressView() {
  return (
    <div className="space-y-10">
      <Streak />
      <div className="classic space-y-10">
        <WeeklyReview />
        <ReviewPage />
        <PerformancePrep />
      </div>
    </div>
  );
}

export { Streak };
