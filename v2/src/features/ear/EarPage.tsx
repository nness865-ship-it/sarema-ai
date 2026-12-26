import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Link2, Mic, Play, RotateCcw, Target, X } from "lucide-react";
import { audio } from "@/core/audio/engine";
import { saHz, useSession } from "@/core/session";
import { HARMONIUM_KEY } from "@/core/music/swar";
import { noteName, ragaById } from "@/core/music/ragas";
import { hzToMidi, playHarmonium, preloadHarmonium } from "@/features/harmonium/voice";
import { useTanpura } from "@/features/tanpura/store";
import { useRiyaz } from "@/features/riyaz/store";
import { Swar } from "@/features/riyaz/Notation";
import { startMicPitch } from "@/classic/utils/micPitch";
import { logPractice } from "@/core/practiceLog";
import { Segmented, cx } from "@/ui/kit";

// ------------------------------------------------------------- mastery

type Level = "not" | "learning" | "steady" | "sure";
const MKEY = "sarema2:ear-mastery";
/** per swar (0..11): recent results, newest last */
type Mastery = Record<number, boolean[]>;
const loadM = (): Mastery => { try { return JSON.parse(localStorage.getItem(MKEY) ?? "{}"); } catch { return {}; } };
const saveM = (m: Mastery) => { try { localStorage.setItem(MKEY, JSON.stringify(m)); } catch { /* */ } };

export function levelOf(results: boolean[] | undefined): Level {
  if (!results || results.length < 3) return results?.length ? "learning" : "not";
  const recent = results.slice(-10);
  const acc = recent.filter(Boolean).length / recent.length;
  if (recent.length >= 8 && acc >= 0.9) return "sure";
  if (acc >= 0.7) return "steady";
  return "learning";
}
const LEVEL_STYLE: Record<Level, string> = { not: "bg-ink-4", learning: "bg-sky-400/70", steady: "bg-saffron/80", sure: "bg-sur" };
const LEVEL_LABEL: Record<Level, string> = { not: "Not yet", learning: "Learning", steady: "Steady", sure: "Sure" };

// ------------------------------------------------------------- audio

function useNotePlayer() {
  const sa = useSession((s) => s.sa);
  const hz = saHz(sa);
  useEffect(() => { void preloadHarmonium(Array.from({ length: 25 }, (_, i) => hzToMidi(hz) + i - 5)); }, [hz]);
  return useCallback(
    async (notes: number[], gap = 0.75, cents = 0) => {
      const t0 = audio.ctx.currentTime + 0.06;
      for (let i = 0; i < notes.length; i++) await playHarmonium(hzToMidi(hz) + notes[i] + (i === notes.length - 1 ? cents / 100 : 0), t0 + i * gap, gap * 0.92, 0.55, audio.bus("melody"));
      return notes.length * gap;
    },
    [hz],
  );
}

const PRESETS: { id: string; label: string; notes: number[] }[] = [
  { id: "sgp", label: "Sa Ga Pa", notes: [0, 4, 7] },
  { id: "five", label: "Sa Re Ga Ma Pa", notes: [0, 2, 4, 5, 7] },
  { id: "shuddh", label: "All shuddh", notes: [0, 2, 4, 5, 7, 9, 11] },
  { id: "raga", label: "My raga's notes", notes: [] },
  { id: "all", label: "All 12", notes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
];

// ------------------------------------------------------------- keyboard

function SwaraKeys({ notes, mastery, onTap, mark }: { notes: number[]; mastery: Mastery; onTap: (n: number) => void; mark?: Record<number, "right" | "wrong"> }) {
  const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const black = [1, 3, 6, 8, 10];
  const whites = all.filter((n) => !black.includes(n));
  const W = 100 / whites.length;
  return (
    <div className="relative h-44 select-none">
      {whites.map((n, i) => {
        const enabled = notes.includes(n % 12) || (n === 12 && notes.includes(0));
        const lv = levelOf(mastery[n % 12]);
        return (
          <button key={n} disabled={!enabled} onClick={() => onTap(n)} className={cx("absolute bottom-0 top-0 flex flex-col items-center justify-end rounded-b-xl border pb-3 transition-colors disabled:opacity-30", mark?.[n] === "right" ? "border-sur bg-sur/15" : mark?.[n] === "wrong" ? "border-besur bg-besur/15" : "border-line bg-[linear-gradient(to_bottom,#141414,#0b0b0b)] hover:bg-[linear-gradient(to_bottom,#1a1a1a,#111)]")} style={{ left: `${i * W}%`, width: `calc(${W}% - 4px)` }}>
            <Swar n={n} size="md" />
            <span className={cx("mt-2 h-1 w-6 rounded-full", LEVEL_STYLE[lv])} />
          </button>
        );
      })}
      {all.filter((n) => black.includes(n)).map((n) => {
        const wi = whites.filter((w) => w < n).length;
        const enabled = notes.includes(n);
        const lv = levelOf(mastery[n]);
        return (
          <button key={n} disabled={!enabled} onClick={() => onTap(n)} className={cx("absolute top-0 z-10 flex h-[56%] flex-col items-center justify-end rounded-b-lg border pb-2 transition-colors disabled:opacity-30", mark?.[n] === "right" ? "border-sur bg-sur/30" : mark?.[n] === "wrong" ? "border-besur bg-besur/30" : "border-line-strong bg-ink-4 hover:bg-[#262626]")} style={{ left: `calc(${wi * W}% - ${W * 0.3}%)`, width: `${W * 0.6}%` }}>
            <Swar n={n} size="sm" />
            <span className={cx("mt-1.5 h-1 w-4 rounded-full", LEVEL_STYLE[lv])} />
          </button>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------- name it

function NameIt({ pool, mastery, record }: { pool: number[]; mastery: Mastery; record: (n: number, ok: boolean) => void }) {
  const play = useNotePlayer();
  const [len, setLen] = useState<1 | 3>(1);
  const [q, setQ] = useState<number[] | null>(null);
  const [answered, setAnswered] = useState<number[]>([]);
  const [mark, setMark] = useState<Record<number, "right" | "wrong">>({});
  const [score, setScore] = useState({ ok: 0, n: 0 });

  // Weighted toward swaras you don't know yet.
  const pick = () => {
    const w = pool.map((n) => ({ n, w: { not: 4, learning: 3, steady: 1.5, sure: 1 }[levelOf(mastery[n])] }));
    const total = w.reduce((a, b) => a + b.w, 0);
    let r = Math.random() * total;
    for (const x of w) { r -= x.w; if (r <= 0) return x.n; }
    return pool[0];
  };
  const ask = async () => {
    const notes = Array.from({ length: len }, pick);
    setQ(notes); setAnswered([]); setMark({});
    await play([0], 0.9); // Sa for reference
    setTimeout(() => void play(notes), 1000);
  };
  const tap = (n: number) => {
    if (!q) { void play([n]); return; }
    const i = answered.length;
    const want = q[i];
    const ok = n % 12 === want % 12;
    record(want % 12, ok);
    setMark((m) => ({ ...m, [n]: ok ? "right" : "wrong", ...(ok ? {} : { [want]: "right" }) }));
    const next = [...answered, n];
    setAnswered(next);
    if (!ok) { void play([want]); setScore((s) => ({ ok: s.ok, n: s.n + 1 })); setTimeout(() => setQ(null), 900); return; }
    if (next.length === q.length) { setScore((s) => ({ ok: s.ok + 1, n: s.n + 1 })); setTimeout(() => void ask(), 700); }
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented value={len} onChange={setLen} options={[{ value: 1, label: "One at a time" }, { value: 3, label: "Three-note phrases" }]} />
        <span className="font-mono text-[12px] text-fg-dim">{score.ok}/{score.n} right</span>
      </div>
      <div className="flex items-center gap-4 rounded-2xl border border-line bg-ink-2/70 p-5">
        <button onClick={() => void (q ? play(q) : ask())} className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-saffron text-ink shadow-[0_0_40px_-8px_rgb(255_157_60/0.8)] active:scale-95" aria-label={q ? "Hear it again" : "Start"}>
          {q ? <RotateCcw size={22} /> : <Play size={24} className="ml-1" />}
        </button>
        <div>
          <div className="display text-[28px] leading-tight">{q ? "Which swara?" : "Hear a swara, tap its name"}</div>
          <div className="text-[12px] text-fg-faint">{q ? `You hear Sa first, then ${len === 1 ? "the swara" : "three swaras"}. ${answered.length}/${q.length} answered.` : "Swaras you know less often come up more."}</div>
        </div>
      </div>
      <SwaraKeys notes={pool} mastery={mastery} onTap={tap} mark={mark} />
    </div>
  );
}

// ------------------------------------------------------------- sing it

function SingIt({ pool, record }: { pool: number[]; record: (n: number, ok: boolean) => void }) {
  const play = useNotePlayer();
  const sa = useSession((s) => s.sa);
  const [target, setTarget] = useState<number | null>(null);
  const [cents, setCents] = useState<number | null>(null);
  const [hold, setHold] = useState(0);
  const [done, setDone] = useState<"ok" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const holdStart = useRef<number | null>(null);
  const tgt = useRef<number | null>(null);
  tgt.current = target;

  useEffect(() => () => stop.current?.(), []);

  const next = useCallback(() => {
    const n = pool[Math.floor(Math.random() * pool.length)];
    setTarget(n); setDone(null); setHold(0); holdStart.current = null;
  }, [pool]);

  const start = async () => {
    setErr(null);
    try {
      stop.current = await startMicPitch((est, t) => {
        if (tgt.current === null) return;
        if (!est || est.clarity < 0.7) { setCents(null); holdStart.current = null; setHold(0); return; }
        const raw = 1200 * Math.log2(est.hz / saHz(useSession.getState().sa)) - tgt.current * 100;
        const c = raw - 1200 * Math.round(raw / 1200);
        setCents(c);
        if (Math.abs(c) <= 30) {
          holdStart.current ??= t;
          const h = Math.min(1, (t - holdStart.current) / 800);
          setHold(h);
          if (h >= 1) { record(tgt.current % 12, true); setDone("ok"); tgt.current = null; setTimeout(next, 900); }
        } else { holdStart.current = null; setHold(0); }
      });
      next();
    } catch { setErr("Microphone access was blocked. Allow it in System Settings → Privacy & Security → Microphone."); }
  };

  return (
    <div className="space-y-5">
      {target === null ? (
        <div className="flex items-center gap-4 rounded-2xl border border-line bg-ink-2/70 p-5">
          <button onClick={() => void start()} className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-saffron text-ink active:scale-95" aria-label="Start"><Mic size={24} /></button>
          <div>
            <div className="display text-[28px] leading-tight">See a swara, sing it</div>
            <div className="text-[12px] text-fg-faint">Hold it in sur for a moment to score. Turn on the tanpura to sing against Sa. Sa = {sa.note}{sa.octave}.</div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-5 rounded-2xl border border-line bg-ink-2/70 p-8">
          <div className={cx("transition-colors", done ? "text-sur" : "text-fg")}><Swar n={target} size="xl" /></div>
          <div className="relative h-3 w-full max-w-md rounded-full bg-ink-4">
            <div className="absolute inset-y-0 left-[35%] right-[35%] rounded-full bg-sur/15" />
            {cents !== null && <div className={cx("absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-[left] duration-75", Math.abs(cents) <= 30 ? "bg-sur" : cents > 0 ? "bg-besur" : "bg-sky-400")} style={{ left: `${50 + Math.max(-50, Math.min(50, cents)) }%` }} />}
          </div>
          <div className="flex w-full max-w-md justify-between text-[11px] text-fg-faint"><span>flat</span><span>{cents === null ? "sing…" : `${cents > 0 ? "+" : ""}${Math.round(cents)}¢`}</span><span>sharp</span></div>
          <div className="h-1 w-full max-w-md overflow-hidden rounded-full bg-ink-4"><div className="h-full bg-sur transition-[width]" style={{ width: `${hold * 100}%` }} /></div>
          <div className="flex gap-2">
            <button onClick={() => void play([0, target], 0.9)} className="rounded-full border border-line-strong px-4 py-1.5 text-[12px] text-fg hover:bg-ink-3">Hear Sa, then it</button>
            <button onClick={() => { record(target % 12, false); next(); }} className="rounded-full px-4 py-1.5 text-[12px] text-fg-faint hover:text-fg">Skip</button>
          </div>
        </div>
      )}
      {err && <p className="text-[12px] text-besur">{err}</p>}
    </div>
  );
}

// ------------------------------------------------------------- games

function SwaraChain({ pool, mastery }: { pool: number[]; mastery: Mastery }) {
  const play = useNotePlayer();
  const [chain, setChain] = useState<number[]>([]);
  const [pos, setPos] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem("sarema2:chain-best") ?? 0));
  const [over, setOver] = useState(false);
  const extend = async (c: number[]) => {
    const next = [...c, pool[Math.floor(Math.random() * pool.length)]];
    setChain(next); setPos(0); setOver(false);
    await play(next, 0.6);
  };
  const tap = (n: number) => {
    if (!chain.length || over) { void play([n]); return; }
    if (n % 12 === chain[pos] % 12) {
      if (pos + 1 === chain.length) {
        if (chain.length > best) { setBest(chain.length); localStorage.setItem("sarema2:chain-best", String(chain.length)); }
        setTimeout(() => void extend(chain), 600);
      } else setPos(pos + 1);
    } else { setOver(true); void play(chain, 0.6); }
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div><div className="display text-[26px]">Swara chain</div><div className="text-[12px] text-fg-faint">Tap the chain back. It grows by one each time.</div></div>
        <div className="text-right font-mono text-[12px] text-fg-dim">length {chain.length} · best {best}</div>
      </div>
      <div className="flex gap-2">
        <button onClick={() => void extend([])} className="rounded-full bg-saffron px-4 py-2 text-[13px] font-medium text-ink">{chain.length ? "Start over" : "Start"}</button>
        {chain.length > 0 && <button onClick={() => void play(chain, 0.6)} className="rounded-full border border-line-strong px-4 py-2 text-[13px] text-fg">Hear again</button>}
        {over && <span className="self-center text-[13px] text-besur">Missed it. That was: {chain.map((n, i) => <Swar key={i} n={n} size="sm" />)}</span>}
      </div>
      <SwaraKeys notes={pool} mastery={mastery} onTap={tap} />
    </div>
  );
}

function InSur() {
  const play = useNotePlayer();
  const [off, setOff] = useState(40); // difficulty in cents
  const [q, setQ] = useState<{ note: number; cents: number } | null>(null);
  const [res, setRes] = useState<string | null>(null);
  const [score, setScore] = useState({ ok: 0, n: 0 });
  const ask = async () => {
    const note = [0, 4, 5, 7, 9][Math.floor(Math.random() * 5)];
    const kind = Math.floor(Math.random() * 3) - 1; // -1 low, 0 sur, 1 high
    setQ({ note, cents: kind * off });
    setRes(null);
    await play([0, note], 0.9, kind * off);
  };
  const answer = (a: -1 | 0 | 1) => {
    if (!q) return;
    const truth = Math.sign(q.cents);
    const ok = a === truth;
    setScore((s) => ({ ok: s.ok + (ok ? 1 : 0), n: s.n + 1 }));
    setOff((o) => Math.max(5, Math.min(60, ok ? o - 4 : o + 6)));
    setRes(ok ? "Right" : `It was ${truth === 0 ? "in sur" : truth < 0 ? `${-q.cents}¢ low` : `${q.cents}¢ high`}`);
    setQ(null);
    setTimeout(() => void ask(), 1100);
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div><div className="display text-[26px]">In sur?</div><div className="text-[12px] text-fg-faint">You hear Sa, then a swara. Is it low, in sur, or high? It gets finer as you get it right.</div></div>
        <div className="text-right font-mono text-[12px] text-fg-dim">{score.ok}/{score.n} · now ±{off}¢</div>
      </div>
      {!q && !res ? (
        <button onClick={() => void ask()} className="rounded-full bg-saffron px-5 py-2 text-[13px] font-medium text-ink">Start</button>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {([[-1, "Low"], [0, "In sur"], [1, "High"]] as const).map(([v, l]) => (
            <button key={v} disabled={!q} onClick={() => answer(v)} className={cx("h-20 rounded-2xl border text-[16px] transition-colors disabled:opacity-50", v === 0 ? "border-sur/40 text-sur hover:bg-sur/10" : v < 0 ? "border-sky-400/40 text-sky-400 hover:bg-sky-400/10" : "border-besur/40 text-besur hover:bg-besur/10")}>{l}</button>
          ))}
        </div>
      )}
      {res && <p className={cx("text-[13px]", res === "Right" ? "text-sur" : "text-fg-dim")}>{res}</p>}
      {q && <button onClick={() => void play([0, q.note], 0.9, q.cents)} className="text-[12px] text-fg-faint hover:text-fg">Hear again</button>}
    </div>
  );
}

// ------------------------------------------------------------- page

type ModeId = "name" | "sing" | "chain" | "insur";

export default function EarPage() {
  const sa = useSession((s) => s.sa);
  const tp = useTanpura();
  const ragaId = useRiyaz((s) => s.ragaId);
  const [mode, setMode] = useState<ModeId>("name");
  const [preset, setPreset] = useState("sgp");
  const [mastery, setMastery] = useState<Mastery>(loadM);
  const started = useRef(Date.now());
  const play = useNotePlayer();

  useEffect(() => () => logPractice({ kind: "ear", seconds: Math.round((Date.now() - started.current) / 1000) }), []);

  const raga = ragaById(ragaId);
  const pool = preset === "raga" ? [...new Set([...raga.aroh, ...raga.avroh].map((n) => ((n % 12) + 12) % 12))].sort((a, b) => a - b) : PRESETS.find((p) => p.id === preset)!.notes;

  const record = useCallback((n: number, ok: boolean) => {
    setMastery((m) => { const next = { ...m, [n]: [...(m[n] ?? []), ok].slice(-20) }; saveM(next); return next; });
  }, []);

  const MODES: { id: ModeId; label: string; icon: typeof Play }[] = [
    { id: "name", label: "Name it", icon: Target },
    { id: "sing", label: "Sing it", icon: Mic },
    { id: "chain", label: "Swara chain", icon: Link2 },
    { id: "insur", label: "In sur?", icon: Check },
  ];

  return (
    <div className="fade-up">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-[44px] leading-none">Ear training</h1>
        </div>
        <div className="flex items-center gap-3 text-[12px] text-fg-dim">
          Sa {sa.note}{sa.octave} · {HARMONIUM_KEY[sa.note]}
          <button onClick={() => void tp.toggle()} className={cx("flex items-center gap-2 rounded-full border px-3 py-1.5", tp.playing ? "border-saffron/50 bg-saffron/10 text-saffron" : "border-line text-fg-dim hover:text-fg")}>
            <span className={cx("h-2 w-2 rounded-full", tp.playing ? "bg-saffron" : "bg-fg-faint")} /> Tanpura
          </button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]">
        <section className="rounded-2xl border border-line bg-ink-1/80 p-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1 rounded-full border border-line bg-ink-2 p-0.5">
              {MODES.map((m) => (
                <button key={m.id} onClick={() => setMode(m.id)} className={cx("flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors", mode === m.id ? "bg-fg text-ink" : "text-fg-dim hover:text-fg")}>
                  <m.icon size={13} /> {m.label}
                </button>
              ))}
            </div>
            {mode !== "insur" && (
              <select value={preset} onChange={(e) => setPreset(e.target.value)} className="h-8 rounded-full border border-line bg-ink-2 px-3 text-[12px] text-fg outline-none" aria-label="Which swaras">
                {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.id === "raga" ? `${raga.name}'s notes` : p.label}</option>)}
              </select>
            )}
          </div>
          {mode === "name" && <NameIt pool={pool} mastery={mastery} record={record} />}
          {mode === "sing" && <SingIt pool={pool} record={record} />}
          {mode === "chain" && <SwaraChain pool={pool} mastery={mastery} />}
          {mode === "insur" && <InSur />}
        </section>

        <section className="rounded-2xl border border-line bg-ink-1/80 p-5">
          <h3 className="mb-1 text-[11px] font-medium uppercase tracking-[0.16em] text-fg-faint">Your swaras</h3>
          <p className="mb-4 text-[12px] text-fg-faint">Tap one to hear it. Each fills in as you get it right.</p>
          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: 12 }, (_, n) => {
              const lv = levelOf(mastery[n]);
              const r = mastery[n] ?? [];
              return (
                <button key={n} onClick={() => void play([n])} className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-ink-2 py-3 hover:border-line-strong">
                  <Swar n={n} size="md" />
                  <span className="text-[10px] text-fg-dim">{noteName(n)}</span>
                  <span className={cx("h-1 w-8 rounded-full", LEVEL_STYLE[lv])} />
                  <span className="text-[10px] text-fg-faint">{r.length ? `${r.filter(Boolean).length}/${r.length}` : "—"}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-3 text-[11px] text-fg-faint">
            {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => <span key={l} className="flex items-center gap-1.5"><span className={cx("h-1.5 w-3 rounded-full", LEVEL_STYLE[l])} />{LEVEL_LABEL[l]}</span>)}
          </div>
          <button onClick={() => { if (confirm("Clear your ear-training progress?")) { saveM({}); setMastery({}); } }} className="mt-5 flex items-center gap-1.5 text-[11px] text-fg-faint hover:text-besur"><X size={11} /> Reset progress</button>
        </section>
      </div>
    </div>
  );
}
