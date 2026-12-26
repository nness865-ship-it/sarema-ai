import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Mic2, Play, RotateCcw, Star, Waves, X } from "lucide-react";
import { noteName } from "@/core/music/ragas";
import { useTanpura } from "@/features/tanpura/store";
import { useRoutines } from "@/features/routines/routines";
import { Swar } from "@/features/riyaz/Notation";
import { cx } from "@/ui/kit";
import type { Lesson, LessonStep } from "./course";
import { recordEar, useLearn } from "./progress";
import { SingTarget, type SungNote } from "./SingTarget";
import { useNotes } from "./sound";

type Next = (graded?: { ok: number; total: number }) => void;

export const starsFor = (ok: number, total: number) => (total === 0 ? 3 : ok / total >= 0.9 ? 3 : ok / total >= 0.6 ? 2 : 1);

/** Plays a lesson one step at a time. Progress lives in the learn store, so a Riyaz detour comes back to the right step. */
export function LessonPlayer({ lesson, onNext, nextLabel }: { lesson: Lesson; onNext?: () => void; nextLabel?: string }) {
  const active = useLearn((s) => s.active)!;
  const { patchActive, close, finish } = useLearn();
  const tanpura = useTanpura();
  const step = lesson.steps[active.step];
  const doneAll = active.step >= lesson.steps.length;
  const stars = starsFor(active.ok, active.total);

  useEffect(() => {
    if (doneAll) finish(lesson.id, stars);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneAll]);

  const next: Next = (graded) => patchActive({ step: active.step + 1, ok: active.ok + (graded?.ok ?? 0), total: active.total + (graded?.total ?? 0) });

  return (
    <div className="fade-up mx-auto max-w-3xl">
      <div className="mb-8 flex items-center gap-4">
        <button onClick={close} className="grid h-9 w-9 place-items-center rounded-full border border-line text-fg-dim hover:text-fg" aria-label="Close lesson">
          <X size={16} />
        </button>
        <div className="flex flex-1 gap-1">
          {lesson.steps.map((_, i) => (
            <div key={i} className={cx("h-1.5 flex-1 rounded-full transition-colors", i < active.step ? "bg-saffron" : i === active.step ? "bg-saffron/50" : "bg-ink-4")} />
          ))}
        </div>
        <button
          onClick={() => tanpura.toggle()}
          className={cx("flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12px]", tanpura.playing ? "border-saffron/50 text-saffron" : "border-line text-fg-dim hover:text-fg")}
        >
          <Waves size={14} /> Tanpura
        </button>
      </div>

      <p className="mb-2 text-[12px] text-fg-faint">{lesson.title}{!doneAll && ` · ${active.step + 1} of ${lesson.steps.length}`}</p>

      <div className="rounded-3xl border border-line bg-ink-1 p-8 sm:p-10">
        {doneAll ? (
          <div className="py-6 text-center">
            <div className="mb-5 flex justify-center gap-2">
              {[1, 2, 3].map((i) => (
                <Star key={i} size={34} className={i <= stars ? "fill-saffron text-saffron" : "text-ink-4"} />
              ))}
            </div>
            <h2 className="display mb-3 text-[40px] leading-none">{stars === 3 ? "Beautiful." : stars === 2 ? "Well sung." : "Done. Keep at it."}</h2>
            <p className="mb-8 text-fg-dim">
              {active.total ? `${active.ok} of ${active.total} in sur or correct.` : "Lesson complete."} {stars < 3 && active.total > 0 && "Run it again any time to raise your stars."}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button onClick={() => patchActive({ step: 0, ok: 0, total: 0 })} className="flex h-11 items-center gap-2 rounded-full border border-line-strong px-5 text-[14px] hover:bg-ink-3">
                <RotateCcw size={15} /> Again
              </button>
              {onNext ? (
                <button onClick={onNext} className="flex h-11 items-center gap-2 rounded-full bg-saffron px-5 text-[14px] font-medium text-ink">
                  {nextLabel ?? "Next lesson"} <ArrowRight size={15} />
                </button>
              ) : (
                <button onClick={close} className="flex h-11 items-center gap-2 rounded-full bg-saffron px-5 text-[14px] font-medium text-ink">
                  Back to my path <ArrowRight size={15} />
                </button>
              )}
            </div>
          </div>
        ) : (
          <StepView key={`${lesson.id}-${active.step}`} step={step} lesson={lesson} index={active.step} next={next} />
        )}
      </div>
    </div>
  );
}

function StepView({ step, lesson, index, next }: { step: LessonStep; lesson: Lesson; index: number; next: Next }) {
  switch (step.k) {
    case "read":
      return <ReadStep step={step} next={next} />;
    case "listen":
      return <ListenStep step={step} next={next} />;
    case "sing":
      return <SingStep step={step} next={next} />;
    case "quiz":
      return <QuizStep step={step} next={next} />;
    case "ear":
      return <EarStep step={step} next={next} />;
    case "riyaz":
      return <RiyazStep step={step} lesson={lesson} index={index} next={next} />;
  }
}

function Continue({ onClick, label = "Continue", disabled }: { onClick: () => void; label?: string; disabled?: boolean }) {
  return (
    <div className="mt-10 flex justify-end">
      <button disabled={disabled} onClick={onClick} className="flex h-11 items-center gap-2 rounded-full bg-saffron px-6 text-[14px] font-medium text-ink transition-opacity hover:brightness-110 disabled:opacity-30">
        {label} <ArrowRight size={15} />
      </button>
    </div>
  );
}

function Title({ children, kicker }: { children: React.ReactNode; kicker: string }) {
  return (
    <>
      <p className="mb-2 text-[12px] font-medium text-saffron">{kicker}</p>
      <h2 className="display mb-4 text-[36px] leading-[1.05]">{children}</h2>
    </>
  );
}

function NoteRow({ notes, lit }: { notes: number[]; lit: number }) {
  return (
    <div className="flex flex-wrap gap-2">
      {notes.map((n, i) => (
        <div key={i} className={cx("flex h-14 min-w-12 items-center justify-center rounded-xl border px-2 transition-all", i === lit ? "-translate-y-1 border-saffron bg-saffron/15" : "border-line bg-ink-2")}>
          <Swar n={n} size="md" />
        </div>
      ))}
    </div>
  );
}

function ReadStep({ step, next }: { step: Extract<LessonStep, { k: "read" }>; next: Next }) {
  const { play } = useNotes();
  const [lit, setLit] = useState(-1);
  return (
    <div>
      <Title kicker="Learn">{step.title}</Title>
      <p className="max-w-[62ch] text-[17px] leading-relaxed text-fg-dim">{step.body}</p>
      {step.notes && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <NoteRow notes={step.notes} lit={lit} />
          <button onClick={() => play(step.notes!, 0.7, setLit)} className="grid h-11 w-11 place-items-center rounded-full border border-line-strong hover:bg-ink-3" aria-label="Play">
            <Play size={15} />
          </button>
        </div>
      )}
      <Continue onClick={() => next()} />
    </div>
  );
}

function ListenStep({ step, next }: { step: Extract<LessonStep, { k: "listen" }>; next: Next }) {
  const { play } = useNotes();
  const [lit, setLit] = useState(-1);
  const [heard, setHeard] = useState(false);
  const go = async () => {
    await play(step.notes, step.gap ?? 0.75, setLit);
    setHeard(true);
  };
  useEffect(() => {
    const t = setTimeout(go, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div>
      <Title kicker="Listen">{step.title}</Title>
      {step.body && <p className="mb-6 text-[16px] text-fg-dim">{step.body}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <NoteRow notes={step.notes} lit={lit} />
      </div>
      <button onClick={go} className="mt-6 flex h-10 items-center gap-2 rounded-full border border-line-strong px-4 text-[13px] hover:bg-ink-3">
        <Play size={14} /> Play again
      </button>
      <Continue onClick={() => next()} disabled={!heard} />
    </div>
  );
}

function SingStep({ step, next }: { step: Extract<LessonStep, { k: "sing" }>; next: Next }) {
  const [res, setRes] = useState<SungNote[] | null | undefined>(undefined);
  const ok = res ? res.filter((r) => r.ok).length : 0;
  return (
    <div>
      <Title kicker="Sing">{step.title}</Title>
      <p className="mb-8 text-[16px] text-fg-dim">{step.body ?? "Sing each note back and hold it until it turns green."}</p>
      <SingTarget notes={step.notes} hold={step.hold ?? 1} onDone={setRes} />
      {res !== undefined && (
        <div className="mt-6 text-center">
          {res === null ? (
            <p className="text-[14px] text-fg-dim">Skipped. This one won't count towards your stars.</p>
          ) : (
            <p className={cx("text-[15px]", ok === res.length ? "text-sur" : "text-fg-dim")}>
              {ok === res.length ? "All in sur." : `${ok} of ${res.length} in sur.`}{" "}
              {res.filter((r) => !r.ok && r.cents !== null).map((r) => `${noteName(r.n)} was ${r.cents! > 0 ? "sharp" : "flat"}`).join(", ")}
            </p>
          )}
        </div>
      )}
      <Continue onClick={() => next(res ? { ok, total: res.length } : undefined)} disabled={res === undefined} />
    </div>
  );
}

function QuizStep({ step, next }: { step: Extract<LessonStep, { k: "quiz" }>; next: Next }) {
  const { pair, chord } = useNotes();
  const [picked, setPicked] = useState<number | null>(null);
  const sound = async () => {
    if (!step.play) return;
    if (step.together) await chord(step.play, 2.4, step.cents ?? 0);
    else await pair(step.play, step.cents ?? 0);
  };
  useEffect(() => {
    if (!step.play) return;
    const t = setTimeout(sound, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const right = picked === step.a;
  return (
    <div>
      <Title kicker="Question">{step.q}</Title>
      {step.play && (
        <button onClick={sound} className="mb-6 flex h-10 items-center gap-2 rounded-full border border-line-strong px-4 text-[13px] hover:bg-ink-3">
          <Play size={14} /> Play
        </button>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {step.opts.map((o, i) => (
          <button
            key={o}
            disabled={picked !== null}
            onClick={() => setPicked(i)}
            className={cx(
              "flex min-h-14 items-center justify-between rounded-2xl border px-5 text-left text-[15px] transition-colors",
              picked === null ? "border-line bg-ink-2 hover:border-line-strong" : i === step.a ? "border-sur/60 bg-sur/10 text-sur" : i === picked ? "border-besur/60 bg-besur/10 text-besur" : "border-line bg-ink-2 opacity-50",
            )}
          >
            {o}
            {picked !== null && i === step.a && <Check size={16} />}
          </button>
        ))}
      </div>
      {picked !== null && (
        <p className="mt-5 text-[15px] text-fg-dim">
          <span className={right ? "text-sur" : "text-besur"}>{right ? "Correct. " : "Not quite. "}</span>
          {step.why}
        </p>
      )}
      <Continue onClick={() => next({ ok: right ? 1 : 0, total: 1 })} disabled={picked === null} />
    </div>
  );
}

const SHORT = ["Sa", "re", "Re", "ga", "Ga", "Ma", "Ma'", "Pa", "dha", "Dha", "ni", "Ni"];

function EarStep({ step, next }: { step: Extract<LessonStep, { k: "ear" }>; next: Next }) {
  const { play } = useNotes();
  const questions = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < step.count; i++) {
      let n = step.pool[Math.floor(Math.random() * step.pool.length)];
      if (out.length && n === out.at(-1) && step.pool.length > 1) n = step.pool[(step.pool.indexOf(n) + 1) % step.pool.length];
      out.push(n);
    }
    return out;
  }, [step]);
  const [q, setQ] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const target = questions[q];
  const sound = () => play([0, target], 0.85);
  useEffect(() => {
    if (q >= questions.length) return;
    const t = setTimeout(sound, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  if (q >= questions.length)
    return (
      <div>
        <Title kicker="Ear">{step.title}</Title>
        <p className="display text-[64px] leading-none text-saffron">
          {score}/{questions.length}
        </p>
        <p className="mt-3 text-fg-dim">{score === questions.length ? "A perfect ear today." : "The swars you missed come back in your daily riyaz."}</p>
        <Continue onClick={() => next({ ok: score, total: questions.length })} />
      </div>
    );
  const choose = (n: number) => {
    setPicked(n);
    const ok = n === target;
    recordEar(target, ok);
    if (ok) setScore((s) => s + 1);
    setTimeout(() => {
      setPicked(null);
      setQ((x) => x + 1);
    }, ok ? 700 : 1500);
  };
  return (
    <div>
      <Title kicker={`Ear · ${q + 1} of ${questions.length}`}>{step.title}</Title>
      <p className="mb-6 text-[16px] text-fg-dim">You'll hear Sa, then another swar. Which is it?</p>
      <button onClick={sound} className="mb-6 flex h-10 items-center gap-2 rounded-full border border-line-strong px-4 text-[13px] hover:bg-ink-3">
        <Play size={14} /> Play again
      </button>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {step.pool.map((n) => (
          <button
            key={n}
            disabled={picked !== null}
            onClick={() => choose(n)}
            className={cx(
              "flex h-16 flex-col items-center justify-center rounded-2xl border transition-colors",
              picked === null ? "border-line bg-ink-2 hover:border-line-strong" : n === target ? "border-sur/60 bg-sur/10" : n === picked ? "border-besur/60 bg-besur/10" : "border-line bg-ink-2 opacity-40",
            )}
          >
            <Swar n={n} size="md" />
            <span className="text-[10.5px] text-fg-faint">{SHORT[((n % 12) + 12) % 12]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function RiyazStep({ step, lesson, index, next }: { step: Extract<LessonStep, { k: "riyaz" }>; lesson: Lesson; index: number; next: Next }) {
  const start = () => {
    useLearn.getState().patchActive({ step: index + 1 });
    useRoutines.getState().start({
      id: `lesson-${lesson.id}-${index}`,
      title: lesson.title,
      desc: step.body,
      tags: [],
      returnTo: "learn",
      steps: [{ title: step.title, exerciseId: step.exerciseId, minutes: step.minutes, ragaId: step.ragaId, how: step.body, settings: { taalId: "teentaal", range: "1", ...step.settings } }],
    });
  };
  return (
    <div>
      <Title kicker={`Riyaz · ${step.minutes} min`}>{step.title}</Title>
      <p className="mb-8 max-w-[62ch] text-[16px] text-fg-dim">{step.body}</p>
      <div className="flex flex-wrap gap-2">
        <button onClick={start} className="flex h-11 items-center gap-2 rounded-full bg-saffron px-6 text-[14px] font-medium text-ink hover:brightness-110">
          <Mic2 size={15} /> Open in the Riyaz trainer
        </button>
        <button onClick={() => next()} className="h-11 rounded-full border border-line px-5 text-[14px] text-fg-dim hover:text-fg">
          Skip for now
        </button>
      </div>
      <p className="mt-5 text-[12.5px] text-fg-faint">The trainer opens with everything set up. Press “Back to lesson” when the time is up.</p>
    </div>
  );
}
