import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Flame, Play, RotateCcw, Sparkles, Star } from "lucide-react";
import { noteName } from "@/core/music/ragas";
import { streak } from "@/core/practiceLog";
import { cx } from "@/ui/kit";
import { LEVELS, allLessons, lessonMinutes, levelById, type LevelId } from "./course";
import { nextLesson, todayPlan, useLearn, weakSwars } from "./progress";

/** The course home: level, continue, today's riyaz, and the path of modules. */
export function LearnHome() {
  const { level, done, placement, open, setLevel } = useLearn();
  const [browse, setBrowse] = useState<LevelId | null>(null);
  const [, refresh] = useState(0);
  useEffect(() => {
    const on = () => refresh((n) => n + 1);
    window.addEventListener("sarema:practice-logged", on);
    return () => window.removeEventListener("sarema:practice-logged", on);
  }, []);

  if (!level) return <Welcome onTest={() => open("placement")} onPick={setLevel} />;

  const lvl = levelById(level);
  const shown = levelById(browse ?? level);
  const all = allLessons(lvl);
  const finished = all.filter(({ lesson }) => done[lesson.id]).length;
  const next = nextLesson(level, done);
  const plan = todayPlan(level, done);
  const weak = weakSwars().slice(0, 4);
  const days = streak();

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="relative overflow-hidden rounded-3xl border border-saffron/25 bg-gradient-to-br from-saffron/[0.12] via-ink-1 to-ink-1 p-7">
          <p className="mb-1 text-[12px] font-medium text-saffron">{next ? `Continue · ${next.module.title}` : `${lvl.name} complete`}</p>
          <h2 className="display text-[40px] leading-[1.02]">{next ? next.lesson.title : "You've finished every lesson."}</h2>
          <p className="mt-2 text-[15px] text-fg-dim">{next ? next.lesson.blurb : `Move up to the next level, or repeat lessons to earn three stars.`}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {next ? (
              <button onClick={() => open(next.lesson.id)} className="flex h-11 items-center gap-2 rounded-full bg-saffron px-6 text-[14px] font-medium text-ink hover:brightness-110">
                <Play size={15} /> {finished ? "Continue" : "Start the first lesson"}
              </button>
            ) : (
              LEVELS.findIndex((l) => l.id === level) < 2 && (
                <button onClick={() => setLevel(LEVELS[LEVELS.findIndex((l) => l.id === level) + 1].id)} className="flex h-11 items-center gap-2 rounded-full bg-saffron px-6 text-[14px] font-medium text-ink">
                  Go to {LEVELS[LEVELS.findIndex((l) => l.id === level) + 1].name} <ArrowRight size={15} />
                </button>
              )
            )}
            {next && <span className="text-[13px] text-fg-faint">about {lessonMinutes(next.lesson)} min</span>}
          </div>
          <div className="mt-7">
            <div className="mb-1.5 flex justify-between text-[12px] text-fg-faint">
              <span>{lvl.name} · {lvl.en}</span>
              <span>{finished} of {all.length} lessons</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-ink-4">
              <div className="h-full rounded-full bg-saffron transition-[width]" style={{ width: `${(finished / all.length) * 100}%` }} />
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-line bg-ink-1 p-7">
          <div className="mb-1 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-[12px] font-medium text-saffron"><Sparkles size={13} /> Today's riyaz</p>
            <span className="flex items-center gap-1 text-[12px] text-fg-faint"><Flame size={13} className={days ? "text-saffron" : ""} /> {days} day streak</span>
          </div>
          <h3 className="display mb-4 text-[30px] leading-none">Made for you</h3>
          <ul className="mb-6 space-y-2.5">
            {plan.reasons.map((r) => (
              <li key={r} className="flex gap-2.5 text-[14px] text-fg-dim">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-saffron" />
                {r}
              </li>
            ))}
          </ul>
          <button onClick={() => open("today")} className="flex h-11 items-center gap-2 rounded-full border border-saffron/50 px-5 text-[14px] font-medium text-saffron hover:bg-saffron/10">
            <Play size={15} /> Start today's riyaz
          </button>
          {weak.length > 0 && (
            <div className="mt-6 border-t border-line pt-4">
              <p className="mb-2 text-[12px] text-fg-faint">Needs work</p>
              <div className="flex flex-wrap gap-1.5">
                {weak.map((w) => (
                  <span key={`${w.kind}${w.pc}`} className="rounded-full border border-line bg-ink-2 px-2.5 py-1 text-[12px] text-fg-dim">
                    {noteName(w.pc)} <span className="text-fg-faint">· {w.kind === "sur" ? "sur" : "ear"} {Math.round(w.score * 100)}%</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex gap-1 rounded-full border border-line bg-ink-2 p-0.5">
          {LEVELS.map((l) => (
            <button key={l.id} onClick={() => setBrowse(l.id)} className={cx("rounded-full px-3.5 py-1.5 text-[12px] font-medium", shown.id === l.id ? "bg-fg text-ink" : "text-fg-dim hover:text-fg")}>
              {l.name}
              {l.id === level && <span className={cx("ml-1.5", shown.id === l.id ? "text-ink/60" : "text-saffron")}>●</span>}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-[12px] text-fg-faint">
          {placement && <span>Placed {new Date(placement.at).toLocaleDateString()} · ear {placement.ear}/{placement.earOf}</span>}
          <button onClick={() => open("placement")} className="flex items-center gap-1 hover:text-fg"><RotateCcw size={12} /> Retake the level test</button>
          {shown.id !== level && (
            <button onClick={() => setLevel(shown.id)} className="rounded-full border border-line px-3 py-1 text-fg-dim hover:text-fg">Make {shown.name} my level</button>
          )}
        </div>
      </div>

      <Path levelId={shown.id} current={next?.lesson.id ?? null} />
    </div>
  );
}

function Path({ levelId, current }: { levelId: LevelId; current: string | null }) {
  const { done, open } = useLearn();
  const lvl = levelById(levelId);
  return (
    <div className="space-y-4">
      {lvl.modules.map((m, mi) => {
        const n = m.lessons.filter((l) => done[l.id]).length;
        return (
          <section key={m.id} className="rounded-3xl border border-line bg-ink-1 p-6">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <div>
                <p className="text-[12px] text-fg-faint">Module {mi + 1}</p>
                <h3 className="display text-[28px] leading-tight">{m.title}</h3>
                <p className="text-[14px] text-fg-dim">{m.blurb}</p>
              </div>
              <span className={cx("shrink-0 text-[12px]", n === m.lessons.length ? "text-sur" : "text-fg-faint")}>{n === m.lessons.length ? "Complete" : `${n}/${m.lessons.length}`}</span>
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              {m.lessons.map((l, li) => {
                const d = done[l.id];
                const isNext = l.id === current;
                return (
                  <button
                    key={l.id}
                    onClick={() => open(l.id)}
                    className={cx(
                      "group flex items-center gap-4 rounded-2xl border p-4 text-left transition-colors",
                      isNext ? "border-saffron/50 bg-saffron/[0.06]" : "border-line bg-ink-2 hover:border-line-strong",
                    )}
                  >
                    <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full", d ? "bg-sur/15 text-sur" : isNext ? "bg-saffron text-ink" : "bg-ink-3 text-fg-faint")}>
                      {d ? <Check size={17} /> : isNext ? <Play size={15} /> : <span className="text-[13px]">{li + 1}</span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] text-fg">{l.title}</span>
                      <span className="block truncate text-[12.5px] text-fg-faint">{l.blurb} · {lessonMinutes(l)} min</span>
                    </span>
                    {d && (
                      <span className="flex shrink-0 gap-0.5">
                        {[1, 2, 3].map((i) => <Star key={i} size={12} className={i <= d.stars ? "fill-saffron text-saffron" : "text-ink-4"} />)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Welcome({ onTest, onPick }: { onTest: () => void; onPick: (l: LevelId) => void }) {
  const counts = useMemo(() => LEVELS.map((l) => allLessons(l).length), []);
  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl border border-saffron/25 bg-gradient-to-br from-saffron/[0.14] via-ink-1 to-ink-1 p-10">
        <p className="mb-2 text-[12px] font-medium text-saffron">Start here</p>
        <h2 className="display max-w-[16ch] text-[56px] leading-[0.98]">Find your level, then follow your path.</h2>
        <p className="mt-4 max-w-[56ch] text-[17px] text-fg-dim">
          A three-minute sung and ear test places you on a course of short, interactive lessons: listen, sing back with live grading, answer, and practise in the trainer.
        </p>
        <button onClick={onTest} className="mt-8 flex h-12 items-center gap-2 rounded-full bg-saffron px-7 text-[15px] font-medium text-ink hover:brightness-110">
          Take the level test <ArrowRight size={16} />
        </button>
      </div>
      <p className="text-[13px] text-fg-faint">Or choose a level yourself:</p>
      <div className="grid gap-4 md:grid-cols-3">
        {LEVELS.map((l, i) => (
          <button key={l.id} onClick={() => onPick(l.id)} className="rounded-3xl border border-line bg-ink-1 p-6 text-left transition-colors hover:border-line-strong">
            <p className="text-[12px] text-saffron">Level {i + 1} · {l.en}</p>
            <h3 className="display mt-1 text-[32px] leading-none">{l.name}</h3>
            <p className="mt-3 text-[14px] text-fg-dim">{l.blurb}</p>
            <p className="mt-4 text-[12px] text-fg-faint">{l.modules.length} modules · {counts[i]} lessons</p>
          </button>
        ))}
      </div>
    </div>
  );
}

