import { create } from "zustand";
import { audio } from "@/core/audio/engine";
import { load, save } from "@/core/storage/persist";
import { saHz, useSession } from "@/core/session";
import { taalById, type Taal } from "@/core/music/taal";
import { ragaById, type Raga } from "@/core/music/ragas";
import { exercisesFor, toLines, type Exercise, type Range, type Token } from "@/core/music/exercises";
import { useTanpura } from "@/features/tanpura/store";
import { startMicPitch } from "@/classic/utils/micPitch";
import { logPractice } from "@/core/practiceLog";
import { riyazEngine, type Mix, type Mode, type Phase, type Tick } from "./engine";

export type Chunk = "whole" | 8 | 4;
export type After = "stop" | "repeat" | "next" | "random";
export type Verdict = "sur" | "low" | "high" | "missed";
export interface Grade {
  verdict: Verdict;
  cents: number;
}

interface Settings {
  ragaId: string;
  taalId: string;
  exerciseId: string;
  range: Range;
  laya: 1 | 2 | 4;
  mode: Mode;
  chunk: Chunk;
  onSam: boolean;
  bpm: number;
  mix: Mix;
  favorites: string[];
  custom: { id: string; name: string; text: string; extend: boolean }[];
  /** what happens after the last line */
  after: After;
  /** bpm added each time the exercise repeats (speed trainer) */
  speedUp: number;
  /** don't speed past this */
  speedMax: number;
  /** memory mode: hide notes while you sing */
  hideNotes: boolean;
}

interface State extends Settings {
  raga: Raga;
  taal: Taal;
  exercises: Exercise[];
  exercise: Exercise;
  lines: Token[][];
  playing: boolean;
  loading: boolean;
  loopLine: boolean;
  line: number;
  idx: number;
  phase: Phase;
  matra: number;
  lineStartMatra: number;
  listen: boolean;
  micError: string | null;
  /** live: cents off the expected note (null = no voice) */
  live: { cents: number | null; hz: number | null };
  grades: Record<string, Grade>;
  /** per swar pitch class: [in sur, total] this session */
  stats: Record<number, [number, number]>;
  startedAt: number | null;
  /** extra exercises supplied from outside (Bandish, Custom) */
  external: Exercise | null;
  set: (p: Partial<Settings>) => void;
  setMix: (k: keyof Mix, v: number) => void;
  pick: (id: string) => void;
  useExternal: (ex: Exercise) => void;
  toggle: () => Promise<void>;
  stop: () => void;
  goTo: (line: number) => void;
  setLoop: (v: boolean) => void;
  toggleListen: () => Promise<void>;
  toggleFavorite: (id: string) => void;
  clearGrades: () => void;
  /** new drill phrases */
  reshuffle: () => void;
  /** times the exercise has come round this session */
  rounds: number;
}

const DEFAULTS: Settings = {
  ragaId: "yaman",
  taalId: "teentaal",
  exerciseId: "aroh",
  range: "1",
  laya: 1,
  mode: "call",
  chunk: 8,
  onSam: false,
  bpm: 90,
  mix: { string: 8, tanpura: 6, tabla: 6, swarmandal: 3 },
  favorites: [],
  custom: [],
  after: "stop",
  speedUp: 0,
  speedMax: 200,
  hideNotes: false,
};

const saved = load<Settings>("riyaz", DEFAULTS);

let seed = Math.floor(Math.random() * 1e6);

function build(s: Settings, external: Exercise | null) {
  const raga = ragaById(s.ragaId);
  const taal = taalById(s.taalId);
  const exercises = exercisesFor(raga, s.range, { matras: taal.matras, seed });
  const exercise = external ?? exercises.find((e) => e.id === s.exerciseId) ?? exercises[0];
  return { raga, taal, exercises, exercise, lines: toLines(exercise, s.chunk) };
}

let stopMic: (() => void) | null = null;
let current: { key: string; frames: number[] } | null = null;
let lastUi = 0;

const pc = (n: number) => ((n % 12) + 12) % 12;

export const useRiyaz = create<State>((set, get) => {
  const persist = () => {
    const s = get();
    const out: Settings = { ragaId: s.ragaId, taalId: s.taalId, exerciseId: s.exerciseId, range: s.range, laya: s.laya, mode: s.mode, chunk: s.chunk, onSam: s.onSam, bpm: s.bpm, mix: s.mix, favorites: s.favorites, custom: s.custom, after: s.after, speedUp: s.speedUp, speedMax: s.speedMax, hideNotes: s.hideNotes };
    save("riyaz", out);
  };

  const engineConfig = () => {
    const s = get();
    return {
      saHz: saHz(useSession.getState().sa),
      bpm: s.bpm,
      laya: s.laya,
      taal: s.taal,
      mode: s.mode,
      onSam: s.onSam,
      lines: s.lines,
      ragaNotes: [...new Set([...s.raga.aroh, ...s.raga.avroh])].sort((a, b) => a - b),
      mix: s.mix,
      loopLine: s.loopLine,
      continuous: s.after !== "stop",
    };
  };

  /** Close out the note the singer was on and grade it. */
  const finalize = () => {
    if (!current) return;
    const { key, frames } = current;
    current = null;
    const [li, ni] = key.split(":").map(Number);
    const note = get().lines[li]?.[ni];
    if (typeof note !== "number") return;
    let grade: Grade;
    if (frames.length < 3) grade = { verdict: "missed", cents: 0 };
    else {
      const sorted = [...frames].sort((a, b) => a - b);
      const c = sorted[sorted.length >> 1];
      grade = { verdict: Math.abs(c) <= 25 ? "sur" : c < 0 ? "low" : "high", cents: Math.round(c) };
    }
    const stats = { ...get().stats };
    const k = pc(note);
    const [ok, tot] = stats[k] ?? [0, 0];
    stats[k] = [ok + (grade.verdict === "sur" ? 1 : 0), tot + 1];
    set({ grades: { ...get().grades, [key]: grade }, stats });
  };

  riyazEngine.onTick = (t: Tick) => {
    const s = get();
    const singing = t.phase === "response" || t.phase === "along" || t.phase === "alone";
    // A new pass over a line wipes its old marks.
    if (t.idx === 0 && singing) {
      const grades = { ...s.grades };
      for (const k of Object.keys(grades)) if (k.startsWith(`${t.line}:`)) delete grades[k];
      set({ grades });
    }
    if (s.listen) {
      const line = s.lines[t.line];
      const isNoteStart = singing && t.idx >= 0 && typeof line?.[t.idx] === "number";
      if (isNoteStart || !singing || t.idx < 0) finalize();
      if (isNoteStart) current = { key: `${t.line}:${t.idx}`, frames: [] };
    }
    set({ line: t.line, idx: t.idx, phase: t.phase, matra: t.matra, lineStartMatra: t.lineStartMatra });
  };
  // End of the exercise while continuous: speed up, or move on.
  riyazEngine.onWrap = () => {
    finalize();
    const s = get();
    set({ rounds: s.rounds + 1 });
    if (s.after === "repeat") {
      if (s.speedUp > 0 && s.bpm < s.speedMax) {
        const bpm = Math.min(s.speedMax, s.bpm + s.speedUp);
        set({ bpm });
        riyazEngine.update({ bpm });
      }
      return;
    }
    const pool = s.exercises.filter((e) => e.group === s.exercise.group && e.id !== s.exercise.id);
    const list = s.after === "random" ? s.exercises.filter((e) => e.id !== s.exercise.id && !e.onSam) : s.exercises;
    let next;
    if (s.after === "random") next = list[Math.floor(Math.random() * list.length)];
    else {
      const i = s.exercises.findIndex((e) => e.id === s.exercise.id);
      next = s.exercises.slice(i + 1).find((e) => e.group === s.exercise.group) ?? pool[0];
    }
    if (!next) return;
    if (next.group === "drill") seed++;
    const b = build({ ...s, exerciseId: next.id }, null);
    set({ ...b, exerciseId: next.id, external: null, grades: {}, ...(next.laya ? { laya: next.laya } : {}) });
    persist();
    riyazEngine.update({ lines: b.lines, laya: get().laya });
  };

  riyazEngine.onEnd = () => {
    finalize();
    get().stop();
  };

  const rebuild = () => {
    const s = get();
    const b = build(s, s.external);
    set({ ...b, grades: {} });
    if (riyazEngine.running) {
      riyazEngine.update({ lines: b.lines });
      riyazEngine.goTo(0);
    }
  };

  return {
    ...saved,
    ...build(saved, null),
    playing: false,
    loading: false,
    loopLine: false,
    line: 0,
    idx: -1,
    phase: "call",
    matra: 0,
    lineStartMatra: 1,
    listen: false,
    micError: null,
    live: { cents: null, hz: null },
    grades: {},
    stats: {},
    startedAt: null,
    external: null,
    rounds: 0,

    set: (p) => {
      set(p);
      if (p.bpm !== undefined) set({ bpm: Math.max(20, Math.min(400, Math.round(p.bpm))) });
      persist();
      const s = get();
      if (p.ragaId || p.range || p.chunk || p.exerciseId || p.taalId) {
        if (p.ragaId || p.exerciseId) set({ external: null });
        rebuild();
      }
      if (p.taalId) set({ taal: taalById(s.taalId) });
      riyazEngine.update({ bpm: s.bpm, laya: s.laya, mode: s.mode, onSam: s.onSam, taal: get().taal, continuous: s.after !== "stop" });
      if (p.ragaId) riyazEngine.update({ ragaNotes: [...new Set([...s.raga.aroh, ...s.raga.avroh])] });
    },

    setMix: (k, v) => {
      const mix = { ...get().mix, [k]: v };
      set({ mix });
      persist();
      riyazEngine.update({ mix });
      const tp = useTanpura.getState();
      if (k === "tanpura") {
        if (v === 0 && tp.playing && get().playing) tp.stop();
        else if (tp.playing) tp.set({ volume: v / 10 });
      }
    },

    pick: (id) => {
      const ex = get().exercises.find((e) => e.id === id);
      if (ex?.group === "drill") seed++;
      set({ exerciseId: id, external: null, rounds: 0, ...(ex?.laya ? { laya: ex.laya } : {}), ...(ex?.onSam ? { onSam: true } : {}) });
      persist();
      rebuild();
      riyazEngine.update({ laya: get().laya, onSam: get().onSam });
    },

    reshuffle: () => {
      seed++;
      rebuild();
    },

    useExternal: (ex) => {
      set({ external: ex, ...(ex.laya ? { laya: ex.laya } : {}) });
      rebuild();
      riyazEngine.update({ laya: get().laya });
    },

    toggle: async () => {
      if (get().playing) return get().stop();
      set({ loading: true });
      const tp = useTanpura.getState();
      if (get().mix.tanpura > 0 && !tp.playing) {
        tp.set({ volume: get().mix.tanpura / 10 });
        void tp.toggle();
      }
      await riyazEngine.start(engineConfig(), get().line);
      set({ playing: true, loading: false, startedAt: get().startedAt ?? Date.now() });
    },

    stop: () => {
      riyazEngine.stop();
      finalize();
      const s = get();
      if (s.startedAt) logPractice({ kind: "riyaz", seconds: Math.round((Date.now() - s.startedAt) / 1000), raga: s.raga.name, exercise: s.exercise.title, stats: s.stats });
      set({ playing: false, idx: -1, matra: 0, phase: "call", startedAt: null });
    },

    goTo: (line) => {
      const n = Math.max(0, Math.min(get().lines.length - 1, line));
      set({ line: n });
      if (riyazEngine.running) riyazEngine.goTo(n);
    },

    setLoop: (v) => {
      set({ loopLine: v });
      riyazEngine.update({ loopLine: v });
    },

    toggleListen: async () => {
      if (get().listen) {
        stopMic?.();
        stopMic = null;
        finalize();
        set({ listen: false, live: { cents: null, hz: null } });
        return;
      }
      try {
        set({ micError: null });
        stopMic = await startMicPitch((est, tMs) => {
          const s = get();
          const ctx = audio.ctx;
          const ts = ctx.getOutputTimestamp();
          const at = (ts.contextTime ?? ctx.currentTime) + (tMs - (ts.performanceTime ?? performance.now())) / 1000;
          const sa = saHz(useSession.getState().sa);
          let cents: number | null = null;
          if (est && est.clarity > 0.7) {
            // find the slot sounding at that moment
            const h = riyazEngine.history;
            let rec = null;
            for (let i = h.length - 1; i >= 0 && i > h.length - 64; i--) if (h[i].time <= at) { rec = h[i]; break; }
            let target: number | null = null;
            if (rec && rec.idx >= 0) {
              const line = s.lines[rec.line];
              let ni = rec.idx;
              while (ni > 0 && line[ni] === null) ni--;
              if (typeof line[ni] === "number") target = line[ni] as number;
              const raw = 1200 * Math.log2(est.hz / sa) - (target ?? 0) * 100;
              cents = raw - 1200 * Math.round(raw / 1200); // octave-free
              // ignore the first part of each note (the glide into it)
              const noteStart = h.find((r) => r.line === rec.line && r.idx === ni && r.time <= rec.time && rec.time - r.time < 10);
              const into = noteStart ? at - noteStart.time : 1;
              if (current && current.key === `${rec.line}:${ni}` && into > rec.dur * 0.25) current.frames.push(cents);
            }
            if (target === null) cents = null;
          }
          if (tMs - lastUi > 50) {
            lastUi = tMs;
            set({ live: { cents, hz: est?.hz ?? null } });
          }
        });
        set({ listen: true });
      } catch {
        set({ micError: "Microphone access was blocked. Allow it in System Settings → Privacy & Security → Microphone." });
      }
    },

    toggleFavorite: (id) => {
      const key = `${get().ragaId}:${id}`;
      const favorites = get().favorites.includes(key) ? get().favorites.filter((f) => f !== key) : [...get().favorites, key];
      set({ favorites });
      persist();
    },

    clearGrades: () => set({ grades: {}, stats: {} }),
  };
});

// Sa changes retune the line on the next note.
useSession.subscribe((s, prev) => {
  if (s.sa !== prev.sa) riyazEngine.update({ saHz: saHz(s.sa) });
});
