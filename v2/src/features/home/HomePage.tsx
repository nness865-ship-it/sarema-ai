import { useEffect, useState } from "react";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Ear, Flame, ListChecks, Mic, Pause, Play } from "lucide-react";
import { useNav } from "@/app/routes";
import { useSession } from "@/core/session";
import { NOTE_NAMES, HARMONIUM_KEY } from "@/core/music/swar";
import { streak, week } from "@/core/practiceLog";
import { useTanpura } from "@/features/tanpura/store";
import { useRoutines, READY_MADE, minutesOf } from "@/features/routines/routines";
import { levelById, lessonMinutes } from "@/features/learn/course";
import { dayStamp, nextLesson, todayPlan, useLearn } from "@/features/learn/progress";
import { cx } from "@/ui/kit";

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Late night riyaz" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function useLogTick() {
  const [, set] = useState(0);
  useEffect(() => {
    const on = () => set((n) => n + 1);
    window.addEventListener("sarema:practice-logged", on);
    return () => window.removeEventListener("sarema:practice-logged", on);
  }, []);
}

/** Home: one clear thing to do now, the tanpura, and your week. */
export default function HomePage() {
  useLogTick();
  const go = useNav((s) => s.go);
  const { level, done, todayDone, open } = useLearn();
  const openIn = (id: string) => {
    open(id);
    go("learn:path");
  };
  const next = level ? nextLesson(level, done) : null;
  const plan = level ? todayPlan(level, done) : null;
  const didToday = todayDone === dayStamp();
  const planMins = plan ? Math.round(plan.lesson.steps.reduce((a, s) => a + (s.k === "riyaz" ? s.minutes : 1), 0)) : 0;

  return (
    <div className="fade-up">
      <p className="text-[13px] text-fg-faint">{new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</p>
      <h1 className="display mb-8 mt-1 text-[52px] leading-none">{greeting()}.</h1>

      {/* the one thing to do now */}
      <div className="relative overflow-hidden rounded-3xl border border-saffron/25 bg-gradient-to-br from-saffron/[0.13] via-ink-1 to-ink-1 p-8 sm:p-10">
        {!level ? (
          <>
            <p className="mb-2 text-[13px] font-medium text-saffron">Start here</p>
            <h2 className="display max-w-[18ch] text-[44px] leading-[1.02]">Take the 3-minute level test.</h2>
            <p className="mt-3 max-w-[54ch] text-[16px] text-fg-dim">Sing a few notes and answer six ear questions. SaReMa sets your Sa and puts you on the right course.</p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button onClick={() => openIn("placement")} className="flex h-12 items-center gap-2 rounded-full bg-saffron px-7 text-[15px] font-medium text-ink hover:brightness-110">
                Take the level test <ArrowRight size={16} />
              </button>
              <button onClick={() => go("riyaz")} className="text-[14px] text-fg-dim hover:text-fg">or just practise in the trainer</button>
            </div>
          </>
        ) : !didToday && plan ? (
          <>
            <p className="mb-2 text-[13px] font-medium text-saffron">Today's riyaz · about {planMins} min</p>
            <h2 className="display text-[44px] leading-[1.02]">Made from your weak spots.</h2>
            <ul className="mt-4 space-y-2">
              {plan.reasons.map((r) => (
                <li key={r} className="flex gap-2.5 text-[15px] text-fg-dim">
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-saffron" />
                  {r}
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button onClick={() => openIn("today")} className="flex h-12 items-center gap-2 rounded-full bg-saffron px-7 text-[15px] font-medium text-ink hover:brightness-110">
                <Play size={16} /> Start today's riyaz
              </button>
              {next && (
                <button onClick={() => openIn(next.lesson.id)} className="text-[14px] text-fg-dim hover:text-fg">
                  or continue your lesson: {next.lesson.title}
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-sur">
              {didToday && <><Check size={14} /> Today's riyaz is done</>}
            </p>
            <h2 className="display text-[44px] leading-[1.02]">{next ? next.lesson.title : `${levelById(level).name} is complete.`}</h2>
            <p className="mt-3 text-[16px] text-fg-dim">{next ? `Next in ${next.module.title} · about ${lessonMinutes(next.lesson)} min` : "Move up a level in Learn, or repeat lessons for three stars."}</p>
            <div className="mt-7">
              <button onClick={() => (next ? openIn(next.lesson.id) : go("learn:path"))} className="flex h-12 items-center gap-2 rounded-full bg-saffron px-7 text-[15px] font-medium text-ink hover:brightness-110">
                {next ? <><Play size={16} /> Continue learning</> : <>Open Learn <ArrowRight size={16} /></>}
              </button>
            </div>
          </>
        )}
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-3">
        <TanpuraCard />
        <WeekCard />
        <QuickCard />
      </div>
    </div>
  );
}

function TanpuraCard() {
  const { sa, setSa } = useSession();
  const tp = useTanpura();
  const shift = (d: number) => {
    let i = NOTE_NAMES.indexOf(sa.note) + d;
    let octave = sa.octave;
    if (i < 0) { i += 12; octave -= 1; }
    if (i > 11) { i -= 12; octave += 1; }
    setSa({ note: NOTE_NAMES[i], octave, cents: 0 });
  };
  return (
    <div className="rounded-3xl border border-line bg-ink-1 p-6">
      <p className="mb-4 text-[13px] text-fg-faint">Tanpura</p>
      <div className="flex items-center gap-4">
        <button
          onClick={() => void tp.toggle()}
          className={cx("grid h-14 w-14 shrink-0 place-items-center rounded-full transition-colors", tp.playing ? "bg-saffron text-ink" : "bg-fg text-ink hover:bg-saffron")}
          aria-label={tp.playing ? "Stop tanpura" : "Play tanpura"}
        >
          {tp.playing ? <Pause size={20} /> : <Play size={20} className="ml-0.5" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <button onClick={() => shift(-1)} className="grid h-7 w-7 place-items-center rounded-full text-fg-dim hover:bg-ink-3" aria-label="Sa down a semitone"><ChevronLeft size={15} /></button>
            <span className="display w-16 text-center text-[30px] leading-none">{sa.note}{sa.octave}</span>
            <button onClick={() => shift(1)} className="grid h-7 w-7 place-items-center rounded-full text-fg-dim hover:bg-ink-3" aria-label="Sa up a semitone"><ChevronRight size={15} /></button>
          </div>
          <p className="mt-1 pl-1 text-[12px] text-fg-faint">Your Sa · {HARMONIUM_KEY[sa.note]} · Sa–{tp.second}</p>
        </div>
      </div>
    </div>
  );
}

function WeekCard() {
  const w = week();
  const s = streak();
  const today = w[w.length - 1].minutes;
  return (
    <div className="rounded-3xl border border-line bg-ink-1 p-6">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-[13px] text-fg-faint">This week</p>
        <span className="flex items-center gap-1 text-[13px]"><Flame size={14} className={s ? "text-saffron" : "text-fg-faint"} /> {s} day{s === 1 ? "" : "s"}</span>
      </div>
      <div className="flex items-end justify-between gap-2">
        {w.map((d, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
            <div className="flex h-14 w-full max-w-5 items-end overflow-hidden rounded-full bg-ink-3">
              <div className={cx("w-full rounded-full", d.minutes >= 5 ? "bg-saffron" : "bg-saffron/40")} style={{ height: `${Math.min(100, (d.minutes / 30) * 100)}%` }} />
            </div>
            <span className={cx("text-[10.5px]", d.today ? "text-fg" : "text-fg-faint")}>{d.label}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-fg-faint">{today >= 5 ? `${today} min today. It counts.` : "Five minutes today keeps the streak."}</p>
    </div>
  );
}

function QuickCard() {
  const go = useNav((s) => s.go);
  const start = useRoutines((s) => s.start);
  const hour = new Date().getHours();
  const r = READY_MADE.find((x) => x.id === (hour < 11 ? "morning" : hour >= 17 ? "yaman" : "five"))!;
  const row = "flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-ink-2";
  return (
    <div className="rounded-3xl border border-line bg-ink-1 p-6">
      <p className="mb-2 text-[13px] text-fg-faint">Or jump straight in</p>
      <button onClick={() => go("riyaz:trainer")} className={row}>
        <Mic size={17} className="text-saffron" />
        <span className="flex-1 text-[14px]">Free practice in the trainer</span>
      </button>
      <button onClick={() => start(r)} className={row}>
        <ListChecks size={17} className="text-saffron" />
        <span className="min-w-0 flex-1 truncate text-[14px]">{r.title} <span className="text-fg-faint">· {minutesOf(r)} min</span></span>
      </button>
      <button onClick={() => go("tools:ear")} className={row}>
        <Ear size={17} className="text-saffron" />
        <span className="flex-1 text-[14px]">A quick ear drill</span>
      </button>
    </div>
  );
}
