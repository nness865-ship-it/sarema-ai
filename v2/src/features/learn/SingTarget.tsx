import { useEffect, useRef, useState } from "react";
import { Mic, Play, SkipForward } from "lucide-react";
import { saHz, useSession } from "@/core/session";
import { noteName } from "@/core/music/ragas";
import { startMicPitch } from "@/classic/utils/micPitch";
import { logPractice } from "@/core/practiceLog";
import { Swar } from "@/features/riyaz/Notation";
import { cx } from "@/ui/kit";
import { useNotes } from "./sound";

export interface SungNote {
  n: number;
  ok: boolean;
  /** median offset while held, or null if never found */
  cents: number | null;
}

const WINDOW = 30; // ± cents counted as in sur
const TIMEOUT = 9000;

/**
 * Sing each note in turn. A note passes when it is held within ±30 cents
 * (any octave) for `hold` seconds; after 9 s it is marked missed.
 */
export function SingTarget({ notes, hold = 1, onDone, label = "Start singing", demo = true }: { notes: number[]; hold?: number; onDone: (r: SungNote[] | null) => void; label?: string; demo?: boolean }) {
  const { play } = useNotes();
  const [phase, setPhase] = useState<"ready" | "on" | "done" | "nomic">("ready");
  const [idx, setIdx] = useState(0);
  const [cents, setCents] = useState<number | null>(null);
  const [heldFor, setHeldFor] = useState(0);
  const [results, setResults] = useState<SungNote[]>([]);
  const [demoing, setDemoing] = useState(-2);
  const stopRef = useRef<null | (() => void)>(null);
  const st = useRef({ idx: 0, holdStart: null as number | null, lastIn: 0, noteStart: 0, samples: [] as number[], results: [] as SungNote[], started: 0 });

  useEffect(() => () => stopRef.current?.(), []);

  const finish = (res: SungNote[]) => {
    stopRef.current?.();
    stopRef.current = null;
    setPhase("done");
    const stats: Record<number, [number, number]> = {};
    for (const r of res) {
      const pc = ((r.n % 12) + 12) % 12;
      const a = stats[pc] ?? [0, 0];
      stats[pc] = [a[0] + (r.ok ? 1 : 0), a[1] + 1];
    }
    logPractice({ kind: "lesson", seconds: Math.round((Date.now() - st.current.started) / 1000), stats });
    onDone(res);
  };

  const advance = (ok: boolean, c: number | null) => {
    const s = st.current;
    s.results = [...s.results, { n: notes[s.idx], ok, cents: c }];
    setResults(s.results);
    s.idx += 1;
    s.holdStart = null;
    s.samples = [];
    s.noteStart = performance.now();
    setHeldFor(0);
    if (s.idx >= notes.length) finish(s.results);
    else setIdx(s.idx);
  };

  const start = async () => {
    const s = st.current;
    Object.assign(s, { idx: 0, holdStart: null, lastIn: 0, noteStart: performance.now(), samples: [], results: [], started: Date.now() });
    setIdx(0);
    setResults([]);
    try {
      stopRef.current = await startMicPitch((est, t) => {
        if (s.idx >= notes.length) return;
        const now = performance.now();
        if (now - s.noteStart > TIMEOUT) {
          const med = s.samples.length ? s.samples.sort((a, b) => a - b)[s.samples.length >> 1] : null;
          advance(false, med);
          return;
        }
        if (!est || est.clarity < 0.7) {
          setCents(null);
          if (s.holdStart !== null && t - s.lastIn > 180) {
            s.holdStart = null;
            setHeldFor(0);
          }
          return;
        }
        const raw = 1200 * Math.log2(est.hz / saHz(useSession.getState().sa)) - notes[s.idx] * 100;
        const c = raw - 1200 * Math.round(raw / 1200);
        setCents(c);
        if (Math.abs(c) <= WINDOW) {
          s.lastIn = t;
          s.samples.push(c);
          s.holdStart ??= t;
          const h = (t - s.holdStart) / 1000;
          setHeldFor(h);
          if (h >= hold) {
            const med = s.samples.sort((a, b) => a - b)[s.samples.length >> 1];
            advance(true, Math.round(med));
          }
        } else if (s.holdStart !== null && t - s.lastIn > 180) {
          s.holdStart = null;
          s.samples = [];
          setHeldFor(0);
        }
      });
      setPhase("on");
    } catch {
      setPhase("nomic");
    }
  };

  const current = notes[Math.min(idx, notes.length - 1)];
  const needle = cents === null ? null : Math.max(-50, Math.min(50, cents));

  return (
    <div>
      <div className="mb-5 flex flex-wrap justify-center gap-2">
        {notes.map((n, i) => {
          const r = results[i];
          return (
            <div
              key={i}
              className={cx(
                "flex h-16 min-w-14 flex-col items-center justify-center rounded-xl border px-2 transition-all",
                demoing === i && "-translate-y-1 border-saffron bg-saffron/15",
                r ? (r.ok ? "border-sur/50 bg-sur/10" : "border-besur/50 bg-besur/10") : phase === "on" && i === idx ? "-translate-y-1 border-saffron bg-saffron/10" : "border-line bg-ink-2",
              )}
            >
              <Swar n={n} size="md" />
              <span className={cx("font-mono text-[10px]", r ? (r.ok ? "text-sur" : "text-besur") : "text-fg-faint")}>
                {r ? (r.cents === null ? "missed" : `${r.cents > 0 ? "+" : ""}${r.cents}¢`) : ""}
              </span>
            </div>
          );
        })}
      </div>

      {phase === "on" && (
        <div className="mx-auto max-w-md">
          <p className="mb-3 text-center text-[13px] text-fg-dim">
            Sing <span className="text-fg">{noteName(current)}</span> and hold it
          </p>
          <div className="relative h-14 overflow-hidden rounded-xl border border-line bg-ink-2">
            <div className="absolute inset-y-0 left-[20%] right-[20%] bg-sur/[0.07]" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-sur/40" />
            {needle !== null && (
              <div className={cx("absolute inset-y-2 w-1 -translate-x-1/2 rounded-full transition-[left] duration-75", Math.abs(needle) <= WINDOW ? "bg-sur" : "bg-saffron")} style={{ left: `${50 + needle}%` }} />
            )}
            <div className="absolute bottom-0 left-0 h-1 bg-sur transition-[width] duration-75" style={{ width: `${Math.min(1, heldFor / hold) * 100}%` }} />
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-fg-faint">flat</span>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-fg-faint">sharp</span>
          </div>
          <p className="mt-2 text-center font-mono text-[12px] text-fg-faint">{cents === null ? "listening…" : `${cents > 0 ? "+" : ""}${Math.round(cents)} cents`}</p>
          <div className="mt-4 flex justify-center">
            <button onClick={() => advance(false, null)} className="flex items-center gap-1.5 text-[12px] text-fg-faint hover:text-fg">
              <SkipForward size={13} /> Skip this note
            </button>
          </div>
        </div>
      )}

      {phase === "ready" && (
        <div className="flex flex-wrap justify-center gap-2">
          {demo && (
            <button
              onClick={async () => {
                await play(notes, 0.8, setDemoing);
                setDemoing(-2);
              }}
              className="flex h-11 items-center gap-2 rounded-full border border-line-strong px-5 text-[14px] hover:bg-ink-3"
            >
              <Play size={15} /> Hear it first
            </button>
          )}
          <button onClick={start} className="flex h-11 items-center gap-2 rounded-full bg-saffron px-5 text-[14px] font-medium text-ink hover:brightness-110">
            <Mic size={15} /> {label}
          </button>
        </div>
      )}

      {phase === "nomic" && (
        <div className="text-center">
          <p className="mb-4 text-[14px] text-saffron">The microphone isn't available. Check that SaReMa may use it in System Settings → Privacy → Microphone.</p>
          <div className="flex justify-center gap-2">
            <button onClick={start} className="h-10 rounded-full border border-line-strong px-4 text-[13px] hover:bg-ink-3">Try again</button>
            <button onClick={() => onDone(null)} className="h-10 rounded-full border border-line px-4 text-[13px] text-fg-dim hover:text-fg">Continue without the mic</button>
          </div>
        </div>
      )}
    </div>
  );
}
