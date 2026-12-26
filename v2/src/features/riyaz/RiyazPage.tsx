import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChevronDown, Circle, Download, Infinity as Loop, Loader2, Maximize2, Mic, MicOff, Minimize2, Minus, Pause, Play,
  Plus, SkipBack, SkipForward, Square, Star, Volume2,
} from "lucide-react";
import { HARMONIUM_KEY, NOTE_NAMES } from "@/core/music/swar";
import { saHz, useSession } from "@/core/session";
import { allTaals, layaName } from "@/core/music/taal";
import { RAGAS, noteName } from "@/core/music/ragas";
import { audio } from "@/core/audio/engine";
import { extendSeed, parseSargam, rangeBounds, type Exercise, type Group, type Token } from "@/core/music/exercises";
import { SaPicker } from "@/features/shared/SaPicker";
import { useTanpura } from "@/features/tanpura/store";
import { taalEngine } from "@/features/taal/taalEngine";
import { hzToMidi, playHarmonium } from "@/features/harmonium/voice";
import { cx } from "@/ui/kit";
import { NotationLine, Swar } from "./Notation";
import { strum } from "./swarmandal";
import { useRiyaz, type After, type Chunk } from "./store";
import type { Mix, Mode } from "./engine";

// ------------------------------------------------------------------ bits

function Popover({ label, value, sub, children, wide }: { label: string; value: ReactNode; sub?: string; children: (close: () => void) => ReactNode; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", h);
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("mousedown", h); window.removeEventListener("keydown", k); };
  }, [open]);
  return (
    <div ref={ref} className="relative min-w-0 flex-1">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cx("flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left transition-colors", open ? "border-saffron/50 bg-ink-3" : "border-line bg-ink-2 hover:border-line-strong")}
      >
        <span className="min-w-0">
          <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-saffron/80">{label}{sub ? <span className="text-fg-faint"> · {sub}</span> : null}</span>
          <span className="display block truncate text-[22px] leading-tight text-fg">{value}</span>
        </span>
        <ChevronDown size={15} className={cx("shrink-0 text-fg-faint transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className={cx("fade-up absolute left-0 top-full z-40 mt-2 max-h-[60vh] overflow-y-auto rounded-2xl border border-line-strong bg-ink-2 p-2 shadow-2xl", wide ? "w-[560px]" : "w-full min-w-[260px]")}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function Chip<T extends string | number | boolean>({ value, options, onChange, label }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <label className="flex items-center gap-1.5 rounded-full border border-line bg-ink-2 py-0.5 pl-3 pr-1 text-[12px]">
      <span className="text-fg-faint">{label}</span>
      <select
        value={String(value)}
        onChange={(e) => onChange(options.find((o) => String(o.v) === e.target.value)!.v)}
        className="cursor-pointer rounded-full bg-transparent py-1 pr-1 text-fg outline-none"
      >
        {options.map((o) => <option key={String(o.v)} value={String(o.v)} className="bg-ink-2">{o.l}</option>)}
      </select>
    </label>
  );
}

function RoundBtn({ onClick, title, active, children, size = "md", disabled }: { onClick: () => void; title: string; active?: boolean; children: ReactNode; size?: "md" | "lg"; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      disabled={disabled}
      className={cx(
        "grid shrink-0 place-items-center rounded-full border transition-all active:scale-95 disabled:opacity-40",
        size === "lg" ? "h-[68px] w-[68px]" : "h-11 w-11",
        active ? "border-saffron/60 bg-saffron/15 text-saffron" : "border-line bg-ink-2 text-fg-dim hover:border-line-strong hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}

// ------------------------------------------------------------------ mixer

const TRACKS: { key: keyof Mix; label: string }[] = [
  { key: "string", label: "Harmonium" },
  { key: "tanpura", label: "Tanpura" },
  { key: "tabla", label: "Tabla" },
  { key: "swarmandal", label: "Swarmandal" },
];

function Mixer() {
  const { mix, setMix, raga, taal } = useRiyaz();
  const tp = useTanpura();
  const last = useRef<Mix>({ ...mix });
  const preview = async (k: keyof Mix) => {
    const ctx = audio.ctx;
    const sa = saHz(useSession.getState().sa);
    if (k === "string") {
      const t = ctx.currentTime + 0.05;
      raga.aroh.slice(0, 4).forEach((n, i) => void playHarmonium(hzToMidi(sa) + n, t + i * 0.4, 0.38, 0.5 * Math.pow(Math.max(mix.string, 4) / 10, 1.6), audio.bus("melody")));
    } else if (k === "tanpura") {
      if (!tp.playing) tp.set({ volume: Math.max(mix.tanpura, 4) / 10 });
      void tp.toggle();
    } else if (k === "tabla") {
      await taalEngine.preload();
      const t = ctx.currentTime + 0.05;
      for (let m = 1; m <= Math.min(8, taal.matras); m++) taalEngine.stroke(taal.bols?.[m - 1] ?? (m === 1 ? "dha" : "ta"), t + (m - 1) * 0.35, 0.8);
    } else {
      const freqs = [...new Set([...raga.aroh, ...raga.avroh])].filter((n) => n >= 0 && n <= 12).sort((a, b) => a - b).map((n) => sa * Math.pow(2, n / 12));
      strum(freqs, ctx.currentTime + 0.05, 0.3, audio.bus("melody"));
    }
  };
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-ink-1/80">
      {TRACKS.map(({ key, label }) => {
        const v = mix[key];
        const on = v > 0;
        return (
          <div key={key} className="flex items-center gap-3 px-3 py-2">
            <button
              onClick={() => {
                if (on) { last.current[key] = v; setMix(key, 0); }
                else setMix(key, last.current[key] || 6);
              }}
              className={cx("w-[104px] shrink-0 rounded-lg py-1.5 text-[12px] font-medium transition-colors", on ? "bg-saffron/90 text-ink" : "bg-ink-3 text-fg-faint line-through")}
              title={on ? `Mute ${label}` : `Unmute ${label}`}
            >
              {label}
            </button>
            <input type="range" min={0} max={10} step={1} value={v} style={{ ["--fill" as string]: `${v * 10}%` }} onChange={(e) => setMix(key, Number(e.target.value))} aria-label={`${label} volume`} />
            <span className="w-5 text-right font-mono text-[12px] tabular-nums text-fg-dim">{v}</span>
            <button onClick={() => void preview(key)} className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors", key === "tanpura" && tp.playing ? "bg-saffron text-ink" : "bg-ink-3 text-fg-dim hover:text-fg")} aria-label={`Preview ${label}`}>
              {key === "tanpura" && tp.playing ? <Pause size={12} /> : <Play size={12} className="ml-0.5" />}
            </button>
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ stage

const PHASE_LABEL = { call: "Hear it", response: "Your turn: sing", along: "Sing along", alone: "Sing", wait: "Wait for sam" } as const;

function Stage() {
  const s = useRiyaz();
  const [expand, setExpand] = useState(false);
  const line = s.lines[s.line] ?? [];
  let cur: Token = null;
  if (s.playing && s.idx >= 0) {
    let i = s.idx;
    while (i > 0 && line[i] === null) i--;
    cur = line[i] ?? null;
  }
  const fav = s.favorites.includes(`${s.ragaId}:${s.exercise.id}`);
  const singing = s.phase === "response" || s.phase === "along" || s.phase === "alone";
  const live = s.live.cents;

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-ink-1/80">
      <div className="flex items-start justify-between gap-4 px-6 pt-5">
        <div className="min-w-0">
          <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-saffron/80">{GROUP_LABEL[s.exercise.group]}</div>
          <h2 className="display truncate text-[34px] leading-tight">{s.exercise.title}</h2>
          <div className="text-[12px] text-fg-faint">{s.raga.name} · {layaName(s.bpm)} · {s.laya === 1 ? "ekgun" : s.laya === 2 ? "dugun" : "chaugun"}</div>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => s.toggleFavorite(s.exercise.id)} aria-label={fav ? "Remove from favourites" : "Add to favourites"} className={cx("transition-colors", fav ? "text-saffron" : "text-fg-faint hover:text-fg")}>
            <Star size={20} fill={fav ? "currentColor" : "none"} />
          </button>
          <div className="text-center">
            <div className="text-[10px] uppercase tracking-[0.16em] text-fg-faint">Beat</div>
            <div className={cx("mt-1 grid h-14 w-14 place-items-center rounded-xl font-mono text-[24px] transition-all duration-100", s.matra === 1 ? "bg-saffron text-ink shadow-[0_0_30px_-4px_rgb(255_157_60/0.8)]" : s.matra ? "bg-ink-4 text-fg" : "bg-ink-3 text-fg-faint")}>
              {s.matra || "·"}
            </div>
          </div>
        </div>
      </div>

      <div className="relative flex min-h-[260px] flex-col items-center justify-center px-6 py-6">
        {s.playing ? (
          <div className="mb-6 flex items-center gap-8">
            <div className="flex flex-col items-center">
              <span className={cx("mb-1 text-[11px] uppercase tracking-[0.2em]", singing ? "text-sur" : "text-fg-faint")}>{PHASE_LABEL[s.phase]}</span>
              <span className={cx(singing ? "text-sur" : "text-fg")}>{typeof cur === "number" && !(s.hideNotes && singing) ? <Swar n={cur} size="xl" /> : <span className="display text-[96px] leading-none text-fg-faint/40">{s.hideNotes && singing && typeof cur === "number" ? "?" : "·"}</span>}</span>
              {typeof cur === "number" && !(s.hideNotes && singing) && <span className="mt-1"><Swar n={cur} size="sm" dev /></span>}
            </div>
            {s.listen && (
              <div className="flex w-14 flex-col items-center gap-1" title="How far you are from the note">
                <span className="text-[10px] text-fg-faint">sharp</span>
                <div className="relative h-28 w-2 rounded-full bg-ink-4">
                  <div className="absolute inset-x-0 top-1/2 h-[30px] -translate-y-1/2 rounded-full bg-sur/15" />
                  {live !== null && (
                    <div
                      className={cx("absolute left-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full transition-[top] duration-75", Math.abs(live) <= 25 ? "bg-sur shadow-[0_0_12px_rgb(126_224_168/0.9)]" : live > 0 ? "bg-besur" : "bg-sky-400")}
                      style={{ top: `${50 - Math.max(-50, Math.min(50, live))}%` }}
                    />
                  )}
                </div>
                <span className="text-[10px] text-fg-faint">flat</span>
              </div>
            )}
          </div>
        ) : (
          <p className="mb-6 text-[13px] text-fg-faint">{s.mode === "call" ? "Press play: the harmonium sings a line, then you sing it back." : s.mode === "along" ? "Press play and sing along with the harmonium." : "Press play and sing the line yourself over tanpura and tabla."}</p>
        )}

        <div className={cx("w-full", expand ? "max-h-[46vh] space-y-4 overflow-y-auto" : "")}>
          {(expand ? s.lines.map((l, i) => [l, i] as const) : [[line, s.line] as const]).map(([l, i]) => (
            <div key={i} className={cx("flex justify-center rounded-xl px-2 py-2", expand && i === s.line && "bg-ink-3/60")}>
              <NotationLine
                tokens={l}
                laya={s.laya}
                taal={s.taal}
                startMatra={i === s.line && s.playing ? s.lineStartMatra : 1}
                active={i === s.line && s.playing && s.phase !== "wait" ? s.idx : -1}
                grades={s.grades}
                lineIndex={i}
                compact={expand}
                hidden={s.hideNotes && i === s.line && s.playing && singing}
                onClick={expand ? () => s.goTo(i) : undefined}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-line bg-ink-2/80 px-6 py-2.5 text-[12px]">
        <span className="font-mono text-fg-dim">Line {s.line + 1}/{s.lines.length}{s.rounds > 0 ? ` · round ${s.rounds + 1}` : ""}</span>
        <span className="text-fg-faint">{s.exercise.desc}</span>
        <button onClick={() => setExpand((v) => !v)} className="flex items-center gap-1.5 rounded-full border border-saffron/40 px-3 py-1 text-saffron hover:bg-saffron/10">
          {expand ? <Minimize2 size={12} /> : <Maximize2 size={12} />} {expand ? "Collapse" : "Expand"}
        </button>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ library

const GROUP_LABEL: Record<Group, string> = { long: "Long notes", raga: "Paltas", aalap: "Aalap", taan: "Taan", alankar: "Alankar", laya: "Laya", drill: "Phrase drill", custom: "Custom" };
type Tab = "aalap" | "raga" | "alankar" | "taan" | "laya" | "drill" | "geet" | "custom" | "long" | "fav";
const TABS: { id: Tab; label: string }[] = [
  { id: "aalap", label: "Aalap" },
  { id: "raga", label: "Paltas" },
  { id: "alankar", label: "Alankar" },
  { id: "taan", label: "Taan" },
  { id: "laya", label: "Laya & tihai" },
  { id: "drill", label: "Phrases" },
  { id: "custom", label: "Custom" },
  { id: "long", label: "Long notes" },
  { id: "fav", label: "★" },
];

function preview(ex: Exercise) {
  const toks = [...ex.up.flat(), ...ex.down.flat()].filter((t): t is number => typeof t === "number");
  return toks.slice(0, 14);
}

function ExerciseCard({ ex, active, onPick }: { ex: Exercise; active: boolean; onPick: () => void }) {
  return (
    <button onClick={onPick} className={cx("group w-full rounded-xl border px-3.5 py-2.5 text-left transition-colors", active ? "border-saffron/50 bg-saffron/[0.07]" : "border-line bg-ink-1/70 hover:border-line-strong hover:bg-ink-2")}>
      <div className="flex items-baseline justify-between gap-3">
        <span className={cx("text-[13px]", active ? "text-saffron" : "text-fg")}>{ex.title}</span>
        <span className="shrink-0 text-[10px] text-fg-faint">{ex.laya === 4 ? "chaugun" : ex.laya === 2 ? "dugun" : "ekgun"}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-1 text-fg-dim">{preview(ex).map((n, i) => <Swar key={i} n={n} size="sm" />)}{preview(ex).length >= 14 && <span className="text-fg-faint">…</span>}</div>
      <div className="mt-1 text-[11px] text-fg-faint">{ex.desc}</div>
    </button>
  );
}


function CustomEditor() {
  const s = useRiyaz();
  const [text, setText] = useState("S R G");
  const [name, setName] = useState("");
  const [extend, setExtend] = useState(true);
  const parsed = parseSargam(text);
  const toExercise = (t: string, ext: boolean, title: string): Exercise | null => {
    const p = parseSargam(t);
    if (p.error) return null;
    const notes = p.tokens.filter((x): x is number => x !== null);
    if (ext && notes.length >= 2 && notes.length <= 5 && notes.length === p.tokens.length) {
      const [lo, hi] = rangeBounds(s.raga, s.range);
      const res = extendSeed(s.raga, notes, lo, hi);
      if (res) return { id: `custom-${title}`, group: "custom", title, desc: `${t} … filled in along ${s.raga.name}`, ...res, laya: notes.length > 3 ? 2 : 1 };
    }
    return { id: `custom-${title}`, group: "custom", title, desc: t, up: [p.tokens], down: [], laya: 1 };
  };
  const ext = extend && !parsed.error && parsed.tokens.length <= 5 && parsed.tokens.every((x) => x !== null);
  const seedOk = ext ? !!toExercise(text, true, "x") && toExercise(text, true, "x")!.up.length > 1 : true;
  return (
    <div className="space-y-3">
      <p className="text-[12px] leading-relaxed text-fg-faint">
        Type sargam: <span className="font-mono text-fg-dim">S r R g G M m P d D n N</span> (lowercase = komal, <span className="font-mono">m</span> = tivra Ma), <span className="font-mono">.</span> after a note for mandra, <span className="font-mono">'</span> for taar, <span className="font-mono">-</span> to hold. Type just the first few notes of a palta and it fills in the rest along {s.raga.name}.
      </p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} className="w-full resize-none rounded-xl border border-line bg-ink-2 px-3 py-2 font-mono text-[15px] text-fg outline-none focus:border-fg/30" spellCheck={false} />
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[12px] text-fg-dim">
          <input type="checkbox" checked={extend} onChange={(e) => setExtend(e.target.checked)} className="accent-[#ff9d3c]" /> Fill in the rest
        </label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (to save)" className="h-8 flex-1 rounded-lg border border-line bg-ink-2 px-3 text-[12px] text-fg outline-none" />
      </div>
      {parsed.error ? <p className="text-[12px] text-besur">{parsed.error}</p> : ext && !seedOk ? <p className="text-[12px] text-fg-faint">Those notes don't make a pattern in {s.raga.name}; it'll play as typed.</p> : null}
      <div className="flex gap-2">
        <button disabled={!!parsed.error} onClick={() => { const ex = toExercise(text, extend, name || "Your phrase"); if (ex) s.useExternal(ex); }} className="h-9 flex-1 rounded-full bg-fg text-[13px] font-medium text-ink hover:bg-white disabled:opacity-40">Practise this</button>
        <button
          disabled={!!parsed.error || !name.trim()}
          onClick={() => { s.set({ custom: [...s.custom.filter((c) => c.name !== name.trim()), { id: crypto.randomUUID(), name: name.trim(), text, extend }] }); setName(""); }}
          className="h-9 rounded-full border border-line-strong px-4 text-[13px] text-fg hover:bg-ink-3 disabled:opacity-40"
        >
          Save
        </button>
      </div>
      {s.custom.length > 0 && (
        <div className="space-y-1.5 pt-2">
          <div className="text-[10px] uppercase tracking-[0.16em] text-fg-faint">Saved</div>
          {s.custom.map((c) => (
            <div key={c.id} className="flex items-center gap-2">
              <button onClick={() => { const ex = toExercise(c.text, c.extend, c.name); if (ex) s.useExternal(ex); }} className={cx("flex-1 truncate rounded-lg border px-3 py-2 text-left text-[13px]", s.external?.title === c.name ? "border-saffron/50 text-saffron" : "border-line text-fg hover:border-line-strong")}>
                {c.name} <span className="ml-2 font-mono text-[11px] text-fg-faint">{c.text}</span>
              </button>
              <button onClick={() => s.set({ custom: s.custom.filter((x) => x.id !== c.id) })} className="text-[11px] text-fg-faint hover:text-besur">remove</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Library() {
  const s = useRiyaz();
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.id === s.exercise.group) ? (s.exercise.group as Tab) : "raga");
  // Follow the exercise when something else picks it (a routine, a lesson).
  useEffect(() => {
    if (!s.external && TABS.some((t) => t.id === s.exercise.group)) setTab(s.exercise.group as Tab);
  }, [s.exercise.id, s.ragaId]); // eslint-disable-line react-hooks/exhaustive-deps
  const list: Exercise[] =
    tab === "fav" ? s.exercises.filter((e) => s.favorites.includes(`${s.ragaId}:${e.id}`)) : tab === "custom" ? [] : s.exercises.filter((e) => e.group === tab);
  const families = tab === "alankar" ? [...new Set(list.map((e) => e.desc))] : null;
  const activeId = s.external ? s.external.id : s.exercise.id;

  return (
    <section className="flex min-h-0 flex-col rounded-2xl border border-line bg-ink-1/80">
      <div className="px-5 pt-4">
        <div className="flex items-baseline justify-between">
          <h3 className="display text-[30px] leading-none">{s.raga.name}</h3>
          <span className="text-[11px] text-fg-faint">{s.raga.thaat} thaat{s.raga.time ? ` · ${s.raga.time.toLowerCase()}` : ""}</span>
        </div>
        <div className="mt-3 grid grid-cols-[52px_1fr] gap-y-1.5 text-fg-dim">
          {([["Aroha", s.raga.aroh], ["Avaroha", s.raga.avroh], ["Pakad", s.raga.pakad]] as const).map(([k, notes]) => (
            <div key={k} className="contents">
              <span className="pt-1 text-[10px] uppercase tracking-[0.12em] text-fg-faint">{k}</span>
              <span className="flex flex-wrap gap-x-1.5">{notes.map((n, i) => <Swar key={i} n={n} size="sm" />)}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 text-[11px] text-fg-faint">Vadi <span className="text-fg-dim">{noteName(s.raga.vadi)}</span> · Samvadi <span className="text-fg-dim">{noteName(s.raga.samvadi)}</span> · {s.raga.jati}</div>
        <div className="-mx-1 mt-4 flex flex-wrap gap-1 pb-1">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} className={cx("shrink-0 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors", tab === t.id ? "bg-saffron text-ink" : "text-fg-dim hover:bg-ink-3 hover:text-fg")}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-3">
        {tab === "custom" ? (
          <CustomEditor />
        ) : families ? (
          families.map((f) => (
            <div key={f} className="mb-4">
              <div className="mb-2 text-[10px] uppercase tracking-[0.16em] text-fg-faint">{f}</div>
              <div className="grid gap-2">{list.filter((e) => e.desc === f).map((e) => <ExerciseCard key={e.id} ex={e} active={activeId === e.id} onPick={() => s.pick(e.id)} />)}</div>
            </div>
          ))
        ) : list.length ? (
          <div className="grid gap-2">
            {tab === "drill" && (
              <div className="mb-1 flex items-center justify-between rounded-xl bg-ink-2 px-3.5 py-2.5 text-[12px] text-fg-dim">
                New phrases in {s.raga.name} every time, following its aroha and avaroha.
                <button onClick={s.reshuffle} className="ml-3 shrink-0 rounded-full border border-saffron/40 px-3 py-1 text-saffron hover:bg-saffron/10">New phrases</button>
              </div>
            )}
            {tab === "laya" && <p className="mb-1 text-[12px] text-fg-faint">Tihais are worked out for {s.taal.name} ({s.taal.matras} matras) and start on sam, so the last note lands on the next sam.</p>}
            {list.map((e) => <ExerciseCard key={e.id} ex={e} active={activeId === e.id} onPick={() => s.pick(e.id)} />)}
          </div>
        ) : (
          <p className="text-[13px] text-fg-faint">{tab === "fav" ? "Star an exercise (★ on the notation) to keep it here." : "Nothing here for this raga."}</p>
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ trainer

const SW_LABEL = ["Sa", "re", "Re", "ga", "Ga", "Ma", "Ma'", "Pa", "dha", "Dha", "ni", "Ni"];

function Trainer({ recUrl }: { recUrl: string | null }) {
  const s = useRiyaz();
  const grades = Object.values(s.grades);
  const count = (v: string) => grades.filter((g) => g.verdict === v).length;
  const entries = Object.entries(s.stats).sort((a, b) => Number(a[0]) - Number(b[0]));
  return (
    <section className="rounded-2xl border border-line bg-ink-1/80 p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.16em] text-fg-faint">Trainer</h3>
        <button onClick={s.clearGrades} className="text-[11px] text-fg-faint hover:text-fg">Reset</button>
      </div>
      {!s.listen && !entries.length ? (
        <p className="text-[13px] leading-relaxed text-fg-faint">Turn on the mic (<Mic size={12} className="inline" />) and each note you sing is marked <span className="text-sur">in sur</span>, <span className="text-sky-400">low</span>, <span className="text-besur">high</span> or missed. Headphones help the mic hear only you.</p>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-4 gap-2 text-center">
            {([["sur", "In sur", "text-sur"], ["low", "Low", "text-sky-400"], ["high", "High", "text-besur"], ["missed", "Missed", "text-fg-faint"]] as const).map(([k, l, c]) => (
              <div key={k} className="rounded-xl bg-ink-2 py-2">
                <div className={cx("font-mono text-[20px]", c)}>{count(k)}</div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-fg-faint">{l}</div>
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            {entries.map(([k, [ok, tot]]) => {
              const pct = tot ? ok / tot : 0;
              return (
                <div key={k} className="flex items-center gap-3 text-[12px]">
                  <span className="w-10 text-fg-dim">{SW_LABEL[Number(k)]}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-3"><div className={cx("h-full rounded-full", pct >= 0.75 ? "bg-sur" : pct >= 0.4 ? "bg-saffron" : "bg-besur")} style={{ width: `${pct * 100}%` }} /></div>
                  <span className="w-14 text-right font-mono text-fg-faint">{ok}/{tot}</span>
                </div>
              );
            })}
          </div>
        </>
      )}
      {s.micError && <p className="mt-3 text-[12px] text-besur">{s.micError}</p>}
      {recUrl && (
        <div className="mt-4 space-y-2 border-t border-line pt-4">
          <div className="text-[10px] uppercase tracking-[0.16em] text-fg-faint">Your take</div>
          <audio src={recUrl} controls className="h-9 w-full" />
          <a href={recUrl} download={`riyaz-${s.raga.name}-${new Date().toISOString().slice(0, 16).replace(":", "")}.webm`} className="inline-flex items-center gap-1.5 text-[12px] text-saffron hover:underline"><Download size={12} /> Save recording</a>
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ page

export default function RiyazPage() {
  const s = useRiyaz();
  const { sa, setSa } = useSession();
  const [recording, setRecording] = useState(false);
  const [recUrl, setRecUrl] = useState<string | null>(null);
  const rec = useRef<{ mr: MediaRecorder; stream: MediaStream } | null>(null);
  const baseBpm = useRef(s.bpm);

  const toggleRecord = async () => {
    if (rec.current) {
      rec.current.mr.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const mr = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recUrl) URL.revokeObjectURL(recUrl);
        setRecUrl(URL.createObjectURL(new Blob(chunks, { type: mr.mimeType })));
        rec.current = null;
        setRecording(false);
      };
      mr.start();
      rec.current = { mr, stream };
      setRecording(true);
      if (!s.playing) void s.toggle();
    } catch {
      useRiyaz.setState({ micError: "Microphone access was blocked. Allow it in System Settings → Privacy & Security → Microphone." });
    }
  };

  // keyboard: space play, ←/→ lines, L loop, M mic
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement || e.metaKey) return;
      const st = useRiyaz.getState();
      if (e.code === "Space") { e.preventDefault(); void st.toggle(); }
      if (e.key === "ArrowRight") st.goTo(st.line + 1);
      if (e.key === "ArrowLeft") st.goTo(st.line - 1);
      if (e.key.toLowerCase() === "l") st.setLoop(!st.loopLine);
      if (e.key.toLowerCase() === "m") void st.toggleListen();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  useEffect(() => () => { rec.current?.mr.stop(); }, []);

  const half = s.bpm <= Math.round(baseBpm.current / 2);
  const dbl = s.bpm >= baseBpm.current * 2;
  const semis = (d: number) => {
    const idx = NOTE_NAMES.indexOf(sa.note) + d;
    setSa({ note: NOTE_NAMES[((idx % 12) + 12) % 12], octave: sa.octave + Math.floor(idx / 12) });
  };

  return (
    <div className="fade-up">
      {/* selectors */}
      <div className="mb-4 flex gap-3">
        <Popover label="Raag" value={s.raga.name} sub={s.raga.time || undefined} wide>
          {(close) => (
            <div className="grid grid-cols-2 gap-1">
              {RAGAS.map((r) => (
                <button key={r.id} onClick={() => { s.set({ ragaId: r.id }); close(); }} className={cx("rounded-lg px-3 py-2 text-left", r.id === s.ragaId ? "bg-saffron/10 text-saffron" : "hover:bg-ink-3")}>
                  <div className="text-[14px]">{r.name}</div>
                  <div className="text-[11px] text-fg-faint">{r.thaat}{r.time ? ` · ${r.time.toLowerCase()}` : ""}</div>
                </button>
              ))}
            </div>
          )}
        </Popover>
        <Popover label="Pitch" value={<>{sa.note}<span className="text-fg-faint">{sa.octave}</span></>} sub={HARMONIUM_KEY[sa.note]} wide>
          {() => <div className="p-3"><SaPicker compact /></div>}
        </Popover>
        <Popover label="Taal" value={s.taal.name} sub={`${s.taal.matras} matras`}>
          {(close) => (
            <div className="grid gap-0.5">
              {allTaals().map((t) => (
                <button key={t.id} onClick={() => { s.set({ taalId: t.id }); close(); }} className={cx("flex items-baseline justify-between rounded-lg px-3 py-2 text-left", t.id === s.taalId ? "bg-saffron/10 text-saffron" : "hover:bg-ink-3")}>
                  <span className="text-[14px]">{t.custom && <span className="mr-1 text-saffron">✦</span>}{t.name}</span><span className="font-mono text-[11px] text-fg-faint">{t.matras}</span>
                </button>
              ))}
            </div>
          )}
        </Popover>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,1fr)]">
        <div className="space-y-4">
          <Stage />

          {/* practice options */}
          <div className="flex flex-wrap gap-2">
            <Chip label="Mode" value={s.mode} onChange={(mode: Mode) => s.set({ mode })} options={[{ v: "call", l: "Hear, then sing" }, { v: "along", l: "Sing along" }, { v: "alone", l: "Sing alone" }]} />
            <Chip label="Line" value={s.chunk} onChange={(chunk: Chunk) => s.set({ chunk })} options={[{ v: "whole", l: "Whole" }, { v: 8, l: "Up to 8 notes" }, { v: 4, l: "Up to 4 notes" }]} />
            <Chip label="Laya" value={s.laya} onChange={(laya: 1 | 2 | 4) => s.set({ laya })} options={[{ v: 1, l: "1 · ekgun" }, { v: 2, l: "2 · dugun" }, { v: 4, l: "4 · chaugun" }]} />
            <Chip label="Start" value={s.onSam} onChange={(onSam: boolean) => s.set({ onSam })} options={[{ v: false, l: "Right after" }, { v: true, l: "On sam" }]} />
            <Chip label="Range" value={s.range} onChange={(range: "1" | "1.5" | "2") => s.set({ range })} options={[{ v: "1", l: "1 octave" }, { v: "1.5", l: "1½ octaves" }, { v: "2", l: "2 octaves" }]} />
            <Chip label="Then" value={s.after} onChange={(after: After) => s.set({ after })} options={[{ v: "stop", l: "Stop" }, { v: "repeat", l: "Repeat" }, { v: "next", l: "Next exercise" }, { v: "random", l: "Surprise me" }]} />
            {s.after === "repeat" && (
              <Chip label="Speed up" value={s.speedUp} onChange={(speedUp: number) => s.set({ speedUp })} options={[{ v: 0, l: "Off" }, { v: 2, l: "+2 bpm a round" }, { v: 5, l: "+5 bpm a round" }, { v: 10, l: "+10 bpm a round" }]} />
            )}
            {s.after === "repeat" && s.speedUp > 0 && (
              <Chip label="Up to" value={s.speedMax} onChange={(speedMax: number) => s.set({ speedMax })} options={[80, 100, 120, 160, 200, 240, 300].map((v) => ({ v, l: `${v} bpm` }))} />
            )}
            <Chip label="Notes" value={s.hideNotes} onChange={(hideNotes: boolean) => s.set({ hideNotes })} options={[{ v: false, l: "Always shown" }, { v: true, l: "Hidden while I sing" }]} />
          </div>

          <Mixer />

          {/* tempo / pitch / trainer */}
          <div className="grid grid-cols-[1fr_1fr_auto] gap-3">
            <div className="flex items-center justify-between rounded-2xl border border-line bg-ink-1/80 px-3 py-2">
              <button onClick={() => { s.set({ bpm: s.bpm - 5 }); baseBpm.current = s.bpm - 5; }} className="p-1 text-fg-dim hover:text-fg" aria-label="Slower"><Minus size={18} /></button>
              <div className="text-center"><div className="text-[10px] uppercase tracking-[0.16em] text-fg-faint">BPM</div><div className="font-mono text-[22px] tabular-nums">{s.bpm}</div></div>
              <button onClick={() => { s.set({ bpm: s.bpm + 5 }); baseBpm.current = s.bpm + 5; }} className="p-1 text-fg-dim hover:text-fg" aria-label="Faster"><Plus size={18} /></button>
            </div>
            <div className="flex items-center justify-between rounded-2xl border border-line bg-ink-1/80 px-3 py-2">
              <button onClick={() => semis(-1)} className="p-1 text-fg-dim hover:text-fg" aria-label="Sa down a semitone"><Minus size={18} /></button>
              <div className="text-center"><div className="text-[10px] uppercase tracking-[0.16em] text-fg-faint">Pitch</div><div className="font-mono text-[22px] tabular-nums">{saHz(sa).toFixed(2)}<span className="ml-0.5 text-[12px] text-fg-faint">Hz</span></div></div>
              <button onClick={() => semis(1)} className="p-1 text-fg-dim hover:text-fg" aria-label="Sa up a semitone"><Plus size={18} /></button>
            </div>
            <button onClick={() => void s.toggleListen()} className={cx("flex flex-col items-center justify-center gap-1 rounded-2xl border px-4 text-[10px] font-medium uppercase tracking-[0.16em] transition-colors", s.listen ? "border-sur/50 bg-sur/10 text-sur" : "border-line bg-ink-1/80 text-fg-dim hover:text-fg")}>
              <Volume2 size={16} /> Trainer
            </button>
          </div>

          {/* transport */}
          <div className="flex items-center justify-center gap-2.5 py-1">
            <RoundBtn title="Repeat this line" active={s.loopLine} onClick={() => s.setLoop(!s.loopLine)}><Loop size={17} /></RoundBtn>
            <RoundBtn title="Half speed" active={half} onClick={() => s.set({ bpm: half ? baseBpm.current : Math.round(baseBpm.current / 2) })}><span className="text-[12px] font-semibold">½×</span></RoundBtn>
            <RoundBtn title="Previous line" onClick={() => s.goTo(s.line - 1)}><SkipBack size={17} /></RoundBtn>
            <button
              onClick={() => void s.toggle()}
              aria-label={s.playing ? "Pause" : "Play"}
              className={cx("grid h-[74px] w-[74px] place-items-center rounded-full transition-all active:scale-95", s.playing ? "bg-saffron text-ink shadow-[0_0_50px_-6px_rgb(255_157_60/0.8)]" : "bg-fg text-ink hover:bg-white")}
            >
              {s.loading ? <Loader2 size={26} className="animate-spin" /> : s.playing ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
            </button>
            <RoundBtn title="Next line" onClick={() => s.goTo(s.line + 1)}><SkipForward size={17} /></RoundBtn>
            <RoundBtn title="Double speed" active={dbl} onClick={() => s.set({ bpm: dbl ? baseBpm.current : Math.min(400, baseBpm.current * 2) })}><span className="text-[12px] font-semibold">2×</span></RoundBtn>
            <RoundBtn title={s.listen ? "Stop listening" : "Listen: mark each note you sing"} active={s.listen} onClick={() => void s.toggleListen()}>{s.listen ? <Mic size={17} /> : <MicOff size={17} />}</RoundBtn>
            <RoundBtn title={recording ? "Stop recording" : "Record yourself"} active={recording} onClick={() => void toggleRecord()}>{recording ? <Square size={14} fill="currentColor" /> : <Circle size={15} className="text-besur" fill="currentColor" />}</RoundBtn>
          </div>
          <p className="text-center text-[11px] text-fg-faint">Space play · ← → lines · L repeat · M mic</p>
        </div>

        <div className="space-y-4 xl:sticky xl:top-14 xl:max-h-[calc(100vh-80px)] xl:self-start">
          <div className="xl:max-h-[calc(100vh-80px-0px)] flex min-h-0 flex-col gap-4">
            <Library />
            {(s.listen || Object.keys(s.stats).length > 0 || recUrl) && <Trainer recUrl={recUrl} />}
          </div>
        </div>
      </div>
    </div>
  );
}
