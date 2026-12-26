import { create } from "zustand";
import { swarAccuracy } from "@/core/practiceLog";
import { noteName } from "@/core/music/ragas";
import { allLessons, levelById, type Lesson, type LessonStep, type LevelId } from "./course";

/** Course progress: level, placement result, finished lessons, per-swar results from lessons. */

const KEY = "sarema2:learn";

export interface Placement {
  at: number;
  saHz: number | null;
  steadiness: number | null;
  /** average |cents| on the sung scale */
  scaleCents: number | null;
  ear: number;
  earOf: number;
  suggested: LevelId;
}
interface Saved {
  level: LevelId | null;
  placement: Placement | null;
  done: Record<string, { stars: number; at: number }>;
  /** local date (YYYY-M-D) when today's riyaz was last finished */
  todayDone?: string | null;
}
export const dayStamp = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
const load = (): Saved => {
  try {
    return { level: null, placement: null, done: {}, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { level: null, placement: null, done: {} };
  }
};

export interface Active {
  /** a lesson id, "today" or "placement" */
  id: string;
  step: number;
  ok: number;
  total: number;
}

interface LearnState extends Saved {
  active: Active | null;
  open: (id: string) => void;
  patchActive: (p: Partial<Active>) => void;
  close: () => void;
  setLevel: (l: LevelId) => void;
  setPlacement: (p: Placement) => void;
  finish: (lessonId: string, stars: number) => void;
  reset: () => void;
}

const persist = (s: Saved) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ level: s.level, placement: s.placement, done: s.done, todayDone: s.todayDone ?? null }));
  } catch {
    /* full */
  }
};

export const useLearn = create<LearnState>((set, get) => ({
  ...load(),
  active: null,
  open: (id) => set({ active: { id, step: 0, ok: 0, total: 0 } }),
  patchActive: (p) => {
    const a = get().active;
    if (a) set({ active: { ...a, ...p } });
  },
  close: () => set({ active: null }),
  setLevel: (level) => {
    set({ level });
    persist(get());
  },
  setPlacement: (placement) => {
    set({ placement, level: placement.suggested });
    persist(get());
  },
  finish: (id, stars) => {
    if (id === "today") {
      set({ todayDone: dayStamp() });
      persist(get());
      return;
    }
    const prev = get().done[id];
    set({ done: { ...get().done, [id]: { stars: Math.max(stars, prev?.stars ?? 0), at: Date.now() } } });
    persist(get());
  },
  reset: () => {
    set({ level: null, placement: null, done: {}, todayDone: null });
    persist(get());
  },
}));

export function placementLevel(p: { steadiness: number | null; scaleCents: number | null; ear: number; earOf: number }): LevelId {
  const voice = p.steadiness == null ? null : p.steadiness < 12 ? 2 : p.steadiness < 28 ? 1 : 0;
  const scale = p.scaleCents == null ? null : p.scaleCents < 18 ? 2 : p.scaleCents < 35 ? 1 : 0;
  const ear = (p.ear / Math.max(1, p.earOf)) * 6;
  // Out of 10 when everything was sung; scaled up when a part was skipped.
  const parts = [voice, scale].filter((x): x is number => x !== null);
  const max = 6 + parts.length * 2;
  const score = ((ear + parts.reduce((a, b) => a + b, 0)) / max) * 10;
  return score >= 8 ? "sadhana" : score >= 5 ? "abhyaas" : "shuruaat";
}

/** The first unfinished lesson on the level, or null when it's all done. */
export function nextLesson(level: LevelId, done: Saved["done"]) {
  return allLessons(levelById(level)).find(({ lesson }) => !done[lesson.id]) ?? null;
}

// ------------------------------------------------------------- weak swars

const EKEY = "sarema2:ear-mastery";
function earResults(): Record<number, boolean[]> {
  try {
    return JSON.parse(localStorage.getItem(EKEY) ?? "{}");
  } catch {
    return {};
  }
}
export function recordEar(pc: number, ok: boolean) {
  const m = earResults();
  m[pc] = [...(m[pc] ?? []), ok].slice(-30);
  try {
    localStorage.setItem(EKEY, JSON.stringify(m));
  } catch {
    /* */
  }
}

export interface Weak {
  pc: number;
  /** 0..1, lower is weaker */
  score: number;
  tries: number;
  kind: "sur" | "ear";
}

/** Swars that need work: sung sur accuracy (riyaz + lessons) and ear results, weakest first. */
export function weakSwars(): Weak[] {
  const out: Weak[] = [];
  for (const [k, [ok, tot]] of Object.entries(swarAccuracy())) if (tot >= 6) out.push({ pc: Number(k), score: ok / tot, tries: tot, kind: "sur" });
  for (const [k, res] of Object.entries(earResults())) {
    const recent = res.slice(-12);
    if (recent.length >= 4) out.push({ pc: Number(k), score: recent.filter(Boolean).length / recent.length, tries: recent.length, kind: "ear" });
  }
  return out.filter((w) => w.score < 0.85).sort((a, b) => a.score - b.score);
}

/** Today's riyaz: built from the current lesson's raga and the swars you miss. */
export function todayPlan(level: LevelId, done: Saved["done"]): { lesson: Lesson; reasons: string[] } {
  const weak = weakSwars();
  const surWeak = weak.filter((w) => w.kind === "sur").slice(0, 2).map((w) => w.pc);
  const earWeak = weak.filter((w) => w.kind === "ear").slice(0, 3).map((w) => w.pc);
  const next = nextLesson(level, done) ?? allLessons(levelById(level)).at(-1)!;
  const own = next.lesson.steps.find((s): s is Extract<LessonStep, { k: "riyaz" }> => s.k === "riyaz");
  const riyaz = own ??
    allLessons(levelById(level)).slice(allLessons(levelById(level)).findIndex((x) => x.lesson.id === next.lesson.id)).flatMap(({ lesson }) => lesson.steps).find((s): s is Extract<LessonStep, { k: "riyaz" }> => s.k === "riyaz") ??
    next.lesson.steps.find((s): s is Extract<LessonStep, { k: "riyaz" }> => s.k === "riyaz") ??
    allLessons(levelById(level)).flatMap(({ lesson }) => lesson.steps).find((s): s is Extract<LessonStep, { k: "riyaz" }> => s.k === "riyaz")!;
  const steps: LessonStep[] = [];
  const reasons: string[] = [];

  const warm = surWeak.length ? surWeak : [0];
  const warmNotes = warm.flatMap((pc) => [0, pc]).concat(0);
  steps.push({ k: "listen", title: "Warm-up", body: surWeak.length ? `Long notes on ${warm.map(noteName).join(" and ")}, the swars you most often miss.` : "Long notes on Sa to settle your voice.", notes: warmNotes, gap: 1.4 });
  steps.push({ k: "sing", title: "Hold each note", notes: warmNotes, hold: 1.6 });
  reasons.push(surWeak.length ? `${warm.map(noteName).join(" and ")} drift off sur most often` : "Every riyaz starts with Sa");

  const base = level === "shuruaat" ? [0, 2, 4, 5, 7, 9, 11] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const pool = Array.from(new Set([0, ...earWeak, ...base.filter((x) => earWeak.some((w) => Math.abs(w - x) <= 2))])).sort((a, b) => a - b);
  steps.push({ k: "ear", title: "Ear check", pool: pool.length >= 3 ? pool : base, count: 6 });
  reasons.push(earWeak.length ? `Ear: ${earWeak.map(noteName).join(", ")} and their neighbours` : "Ear: a quick check across the saptak");

  steps.push({ ...riyaz, minutes: Math.max(5, riyaz.minutes) });
  reasons.push(own ? `Riyaz from your current lesson: ${riyaz.title}` : `Riyaz coming up in your path: ${riyaz.title}`);

  return { lesson: { id: "today", title: "Today's riyaz", blurb: "Picked from your weak spots", steps }, reasons };
}
