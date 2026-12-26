import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Mic, Play, X } from "lucide-react";
import { saFromHz, saHz, useSession } from "@/core/session";
import { startMicPitch } from "@/classic/utils/micPitch";
import { cx } from "@/ui/kit";
import { LEVELS, type LevelId } from "./course";
import { placementLevel, useLearn } from "./progress";
import { SingTarget, type SungNote } from "./SingTarget";
import { useNotes } from "./sound";

type Q = { k: string; h: string; opts: string[]; a: number; sound: (n: ReturnType<typeof useNotes>) => Promise<void> };

function makeQuestions(): Q[] {
  const coin = () => Math.random() < 0.5;
  const up1 = coin(), up2 = coin(), komal = coin(), tuned = coin(), same = coin();
  const sw = [2, 4, 5, 7, 9][Math.floor(Math.random() * 5)];
  const names: Record<number, string> = { 2: "Re", 4: "Ga", 5: "Ma", 7: "Pa", 9: "Dha" };
  const phrase = [0, 2, 4, 7, 4];
  const alt = same ? phrase : [0, 2, 5, 7, 4];
  return [
    { k: "Higher or lower?", h: "Is the second note higher or lower?", opts: ["Higher", "Lower"], a: up1 ? 0 : 1, sound: (n) => n.pair([0, up1 ? 1 : -1]) },
    { k: "Name the swar", h: "Sa, then another swar. Which is it?", opts: ["Re", "Ga", "Ma", "Pa", "Dha"], a: ["Re", "Ga", "Ma", "Pa", "Dha"].indexOf(names[sw]), sound: (n) => n.play([0, sw], 0.9) },
    { k: "Higher or lower?", h: "Much closer now. Higher or lower?", opts: ["Higher", "Lower"], a: up2 ? 0 : 1, sound: (n) => n.pair([7, 7], up2 ? 30 : -30) },
    { k: "Komal or shuddh?", h: "Sa, then a Re. Komal Re or shuddh Re?", opts: ["Komal Re", "Shuddh Re"], a: komal ? 0 : 1, sound: (n) => n.play([0, komal ? 1 : 2], 0.9) },
    { k: "In sur?", h: "Sa and Pa together. Is the Pa in tune?", opts: ["In tune", "Out of tune"], a: tuned ? 0 : 1, sound: (n) => n.chord([0, 7], 2.4, tuned ? 0 : coin() ? 22 : -22) },
    {
      k: "Same phrase?",
      h: "Two short phrases. Are they the same?",
      opts: ["Same", "Different"],
      a: same ? 0 : 1,
      sound: async (n) => {
        await n.play(phrase, 0.36);
        await new Promise((r) => setTimeout(r, 450));
        await n.play(alt, 0.36);
      },
    },
  ];
}

/** Sung + ear placement: measures Sa and steadiness, a short scale and six ear questions, then suggests a level. */
export function PlacementTest({ onDone }: { onDone: () => void }) {
  const [stage, setStage] = useState<"intro" | "sa" | "scale" | "ear" | "result">("intro");
  const [sa, setSa] = useState<{ hz: number; sd: number } | null>(null);
  const [scale, setScale] = useState<number | null>(null);
  const [ear, setEar] = useState(0);
  const questions = useMemo(makeQuestions, []);
  const steps = ["sa", "scale", "ear", "result"];
  const at = steps.indexOf(stage);

  return (
    <div className="fade-up mx-auto max-w-3xl">
      <div className="mb-8 flex items-center gap-4">
        <button onClick={onDone} className="grid h-9 w-9 place-items-center rounded-full border border-line text-fg-dim hover:text-fg" aria-label="Close test">
          <X size={16} />
        </button>
        <div className="flex flex-1 gap-1">
          {steps.map((s, i) => (
            <div key={s} className={cx("h-1.5 flex-1 rounded-full", i < at ? "bg-saffron" : i === at ? "bg-saffron/50" : "bg-ink-4")} />
          ))}
        </div>
      </div>
      <div className="rounded-3xl border border-line bg-ink-1 p-8 sm:p-10">
        {stage === "intro" && (
          <div>
            <p className="mb-2 text-[12px] font-medium text-saffron">Level test · about 3 minutes</p>
            <h2 className="display mb-4 text-[44px] leading-none">Let's hear you.</h2>
            <p className="mb-8 max-w-[58ch] text-[17px] text-fg-dim">
              Instead of asking your level, SaReMa listens. You'll sing a comfortable Sa, then five notes of a scale, then answer six ear questions. Headphones help.
            </p>
            <button onClick={() => setStage("sa")} className="flex h-11 items-center gap-2 rounded-full bg-saffron px-6 text-[14px] font-medium text-ink">
              Start <ArrowRight size={15} />
            </button>
          </div>
        )}
        {stage === "sa" && <SingSa onDone={(r) => { setSa(r); setStage("scale"); }} />}
        {stage === "scale" && (
          <ScaleStep
            onDone={(r) => {
              // Nothing heard at all counts as skipped, not as 50 cents out.
              if (r && r.some((x) => x.cents !== null)) setScale(r.reduce((a, x) => a + (x.cents === null ? 50 : Math.abs(x.cents)), 0) / r.length);
              setStage("ear");
            }}
          />
        )}
        {stage === "ear" && <EarQuiz questions={questions} onDone={(n) => { setEar(n); setStage("result"); }} />}
        {stage === "result" && <Result sa={sa} scale={scale} ear={ear} of={questions.length} onDone={onDone} />}
      </div>
    </div>
  );
}

function SingSa({ onDone }: { onDone: (r: { hz: number; sd: number } | null) => void }) {
  const [state, setState] = useState<"ready" | "on" | "got" | "nomic" | "quiet">("ready");
  const [live, setLive] = useState<number | null>(null);
  const [res, setRes] = useState<{ hz: number; sd: number } | null>(null);
  const stop = useRef<null | (() => void)>(null);
  const { setSa: setSession, sa: current } = useSession();
  useEffect(() => () => stop.current?.(), []);

  const start = async () => {
    const got: number[] = [];
    const t0 = performance.now();
    try {
      stop.current = await startMicPitch((est) => {
        if (est && est.clarity >= 0.8) {
          got.push(est.hz);
          setLive(est.hz);
        }
        const elapsed = performance.now() - t0;
        if (got.length >= 200 || elapsed > 9000) {
          stop.current?.();
          stop.current = null;
          if (got.length < 60) return setState("quiet");
          const s = got.slice(20).sort((a, b) => a - b);
          const med = s[s.length >> 1];
          const dev = s.map((f) => 1200 * Math.log2(f / med)).filter((c) => Math.abs(c) < 150);
          const sd = Math.sqrt(dev.reduce((a, v) => a + v * v, 0) / dev.length);
          setRes({ hz: med, sd });
          setState("got");
        }
      });
      setState("on");
    } catch {
      setState("nomic");
    }
  };
  const asSa = res ? saFromHz(res.hz) : null;
  return (
    <div>
      <p className="mb-2 text-[12px] font-medium text-saffron">Part 1 · Your voice</p>
      <h2 className="display mb-4 text-[40px] leading-none">Sing a comfortable Sa.</h2>
      <p className="mb-8 text-[16px] text-fg-dim">Take a breath and hold “aa” on a low, easy note for about four seconds.</p>
      {state === "ready" && (
        <button onClick={start} className="flex h-11 items-center gap-2 rounded-full bg-saffron px-6 text-[14px] font-medium text-ink">
          <Mic size={15} /> Start listening
        </button>
      )}
      {state === "on" && (
        <div className="rounded-2xl border border-line bg-ink-2 p-6 text-center">
          <p className="display text-[48px] leading-none">{live ? `${Math.round(live)} Hz` : "…"}</p>
          <p className="mt-2 text-[13px] text-fg-faint">Keep holding…</p>
        </div>
      )}
      {(state === "nomic" || state === "quiet") && (
        <div>
          <p className="mb-4 text-[14px] text-saffron">{state === "nomic" ? "The microphone isn't available." : "We couldn't hear a steady note. Try a little louder."}</p>
          <div className="flex gap-2">
            <button onClick={start} className="h-10 rounded-full border border-line-strong px-4 text-[13px]">Try again</button>
            <button onClick={() => onDone(null)} className="h-10 rounded-full border border-line px-4 text-[13px] text-fg-dim">Skip the singing</button>
          </div>
        </div>
      )}
      {state === "got" && res && asSa && (
        <div>
          <div className="mb-6 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-line bg-ink-2 p-5">
              <p className="display text-[36px] leading-none">{asSa.note}{asSa.octave}</p>
              <p className="mt-1 text-[12px] text-fg-faint">{Math.round(res.hz)} Hz{asSa.cents ? `, ${asSa.cents > 0 ? "+" : ""}${asSa.cents}¢` : ""}</p>
            </div>
            <div className="rounded-2xl border border-line bg-ink-2 p-5">
              <p className="display text-[36px] leading-none">±{Math.round(res.sd)}¢</p>
              <p className="mt-1 text-[12px] text-fg-faint">{res.sd < 12 ? "Very steady" : res.sd < 28 ? "Steady, a little wobble" : "Wavering: riyaz fixes this"}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setSession({ note: asSa.note, octave: asSa.octave, cents: 0 });
                onDone(res);
              }}
              className="flex h-11 items-center gap-2 rounded-full bg-saffron px-5 text-[14px] font-medium text-ink"
            >
              <Check size={15} /> Use {asSa.note}{asSa.octave} as my Sa
            </button>
            <button onClick={() => onDone(res)} className="h-11 rounded-full border border-line-strong px-5 text-[14px]">
              Keep {current.note}{current.octave}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ScaleStep({ onDone }: { onDone: (r: SungNote[] | null) => void }) {
  const [res, setRes] = useState<SungNote[] | null | undefined>(undefined);
  const sa = useSession((s) => s.sa);
  return (
    <div>
      <p className="mb-2 text-[12px] font-medium text-saffron">Part 1 · Your voice</p>
      <h2 className="display mb-4 text-[40px] leading-none">Now Sa Re Ga Ma Pa.</h2>
      <p className="mb-8 text-[16px] text-fg-dim">From your Sa ({sa.note}{sa.octave}, {Math.round(saHz(sa))} Hz). Hear it first if you like.</p>
      <SingTarget notes={[0, 2, 4, 5, 7]} hold={0.7} onDone={setRes} />
      {res !== undefined && (
        <div className="mt-8 flex justify-end">
          <button onClick={() => onDone(res)} className="flex h-11 items-center gap-2 rounded-full bg-saffron px-6 text-[14px] font-medium text-ink">
            Next: ear questions <ArrowRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

function EarQuiz({ questions, onDone }: { questions: Q[]; onDone: (score: number) => void }) {
  const notes = useNotes();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const q = questions[i];
  useEffect(() => {
    const t = setTimeout(() => void q.sound(notes), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);
  const choose = (k: number) => {
    setPicked(k);
    const s = score + (k === q.a ? 1 : 0);
    setScore(s);
    setTimeout(() => {
      setPicked(null);
      if (i + 1 >= questions.length) onDone(s);
      else setI(i + 1);
    }, 1000);
  };
  return (
    <div>
      <p className="mb-2 text-[12px] font-medium text-saffron">Part 2 · Ear · {i + 1} of {questions.length} · {q.k}</p>
      <h2 className="display mb-6 text-[36px] leading-[1.05]">{q.h}</h2>
      <button onClick={() => q.sound(notes)} className="mb-6 flex h-10 items-center gap-2 rounded-full border border-line-strong px-4 text-[13px] hover:bg-ink-3">
        <Play size={14} /> Play again
      </button>
      <div className="grid gap-2 sm:grid-cols-2">
        {q.opts.map((o, k) => (
          <button
            key={o}
            disabled={picked !== null}
            onClick={() => choose(k)}
            className={cx(
              "min-h-14 rounded-2xl border px-5 text-left text-[15px]",
              picked === null ? "border-line bg-ink-2 hover:border-line-strong" : k === q.a ? "border-sur/60 bg-sur/10 text-sur" : k === picked ? "border-besur/60 bg-besur/10 text-besur" : "border-line bg-ink-2 opacity-40",
            )}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

function Result({ sa, scale, ear, of, onDone }: { sa: { hz: number; sd: number } | null; scale: number | null; ear: number; of: number; onDone: () => void }) {
  const suggested = placementLevel({ steadiness: sa?.sd ?? null, scaleCents: scale, ear, earOf: of });
  const [choice, setChoice] = useState<LevelId>(suggested);
  const setPlacement = useLearn((s) => s.setPlacement);
  const lvl = LEVELS.find((l) => l.id === suggested)!;
  return (
    <div>
      <p className="mb-2 text-[12px] font-medium text-saffron">Your level</p>
      <h2 className="display text-[72px] leading-none text-saffron">{lvl.name}</h2>
      <p className="mt-2 text-[17px] text-fg-dim">{lvl.en}. {lvl.blurb}</p>
      <div className="my-8 grid grid-cols-3 gap-3">
        {[
          [sa ? `±${Math.round(sa.sd)}¢` : "–", "Steadiness on Sa"],
          [scale !== null ? `${Math.round(scale)}¢` : "–", "Average error on the scale"],
          [`${ear}/${of}`, "Ear questions"],
        ].map(([v, l]) => (
          <div key={l} className="rounded-2xl border border-line bg-ink-2 p-4">
            <p className="display text-[30px] leading-none">{v}</p>
            <p className="mt-1 text-[12px] text-fg-faint">{l}</p>
          </div>
        ))}
      </div>
      <p className="mb-3 text-[13px] text-fg-dim">Start on this level, or choose another:</p>
      <div className="mb-8 flex flex-wrap gap-2">
        {LEVELS.map((l) => (
          <button key={l.id} onClick={() => setChoice(l.id)} className={cx("h-10 rounded-full border px-4 text-[13px]", choice === l.id ? "border-saffron bg-saffron/10 text-saffron" : "border-line text-fg-dim hover:text-fg")}>
            {l.name} · {l.en}
          </button>
        ))}
      </div>
      <button
        onClick={() => {
          setPlacement({ at: Date.now(), saHz: sa?.hz ?? null, steadiness: sa?.sd ?? null, scaleCents: scale, ear, earOf: of, suggested: choice });
          onDone();
        }}
        className="flex h-11 items-center gap-2 rounded-full bg-saffron px-6 text-[14px] font-medium text-ink"
      >
        Start my path <ArrowRight size={15} />
      </button>
    </div>
  );
}
