/** Ch.48: a personalized daily riyaz planner, built entirely with plain
 * rules from what the learner tells it (available time, comfort level,
 * raga they're working on) — no LLM, so there's nothing here to
 * hallucinate. Kept on this device only, like the other riyaz-tool stores. */
import { reportSaveFailure } from "./saveFeedback";

export type Comfort = "rusty" | "ok" | "confident";

export interface PlanItem {
  id: string;
  title: string;
  reason: string;
  minutes: number;
  defaultMinutes: number;
  status: "active" | "skipped";
  variant: number; // which swap-alternative is currently shown
}

export interface DailyPlan {
  date: string; // YYYY-MM-DD, local
  isRestDay: boolean;
  isManual: boolean;
  items: PlanItem[];
}

const STORAGE_KEY = "sarema:daily_plan";
const HISTORY_KEY = "sarema:daily_plan_history";
const HISTORY_DAYS_KEPT = 30;

export interface DayHistoryEntry {
  date: string;
  isRestDay: boolean;
  items: { title: string; status: "active" | "skipped"; minutes: number }[];
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function loadTodayPlan(): DailyPlan | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const plan = JSON.parse(raw) as DailyPlan;
    return plan.date === todayKey() ? plan : null;
  } catch {
    return null;
  }
}

export function savePlan(plan: DailyPlan): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plan));
  } catch (err) {
    reportSaveFailure(err instanceof Error ? err.message : "Couldn't save — your browser's local storage may be full.");
  }
  recordDayToHistory(plan);
}

/** Ch.49: every save of today's plan also updates (overwrites, not
 * appends) today's entry in a rolling history, so the weekly review can
 * later look back at what was actually practiced versus skipped — without
 * needing a separate "finish the day" step the learner has to remember. */
function recordDayToHistory(plan: DailyPlan): void {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const history: DayHistoryEntry[] = raw ? JSON.parse(raw) : [];
    const entry: DayHistoryEntry = {
      date: plan.date,
      isRestDay: plan.isRestDay,
      items: plan.items.map((i) => ({ title: i.title, status: i.status, minutes: i.minutes })),
    };
    const withoutToday = history.filter((h) => h.date !== plan.date);
    const next = [...withoutToday, entry]
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .slice(-HISTORY_DAYS_KEPT);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // best-effort only
  }
}

export function loadPlanHistory(days = 7): DayHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const history: DayHistoryEntry[] = raw ? JSON.parse(raw) : [];
    const cutoff = todayKey();
    const cutoffDate = new Date(cutoff);
    cutoffDate.setDate(cutoffDate.getDate() - days);
    const cutoffKey = `${cutoffDate.getFullYear()}-${String(cutoffDate.getMonth() + 1).padStart(2, "0")}-${String(cutoffDate.getDate()).padStart(2, "0")}`;
    return history.filter((h) => h.date > cutoffKey);
  } catch {
    return [];
  }
}

export function clearPlan(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

const WARMUP_VARIANTS = [
  "A few minutes on the tanpura with slow, long Sa-Pa-Sa to settle your ear before anything else.",
  "Hum your way slowly up and down one octave, no words, just to wake up the voice/instrument gently.",
  "A couple of minutes of simple swar matching against the tanpura — no raga grammar yet, just pitch.",
];

const TECHNICAL_BY_COMFORT: Record<Comfort, string[]> = {
  rusty: [
    "Slow aroh and avroh, well under tempo — the point today is settling intonation, not speed.",
    "Just the pakad, repeated slowly, until it feels comfortable again before building anything on top of it.",
  ],
  ok: [
    "Pakad review, then aroh/avroh at a comfortable tempo — a normal refresher, nothing new to prove today.",
    "Alankar-style patterns through the raga's notes to keep technique moving without jumping to anything advanced.",
  ],
  confident: [
    "A taan or two, since the basics are solid — a good day to push speed and clarity a bit.",
    "Faster palta-based runs through the raga, building on what's already comfortable.",
  ],
};

const LISTENING_VARIANTS = [
  "Spend a few minutes just listening to recordings in this raga by a couple of different artists — no analysis, just absorbing how it's shaped. (This app doesn't host audio — that's a deliberate gap, not an oversight.)",
  "Listen back to your own last recording of this raga/phrase, if you have one, just to notice what stands out before you sing it again today.",
];

function reasonFor(available: number, assigned: number, context: string): string {
  return `${context} (about ${assigned} of your ${available} min today)`;
}

function minutesSplit(availableMinutes: number): { warmup: number; technical: number; ragaPractice: number; listening: number } {
  const warmup = Math.max(2, Math.round(availableMinutes * 0.15));
  const listening = Math.max(2, Math.round(availableMinutes * 0.1));
  const remaining = Math.max(0, availableMinutes - warmup - listening);
  const technical = Math.round(remaining * 0.45);
  const ragaPractice = remaining - technical;
  return { warmup, technical, ragaPractice, listening };
}

function mkItem(title: string, reason: string, minutes: number): PlanItem {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title,
    reason,
    minutes,
    defaultMinutes: minutes,
    status: "active",
    variant: 0,
  };
}

export function generatePlan(opts: {
  availableMinutes: number;
  comfort: Comfort;
  ragaName: string;
  includeReflection: boolean;
}): DailyPlan {
  const { availableMinutes, comfort, ragaName, includeReflection } = opts;
  const split = minutesSplit(availableMinutes);
  const items: PlanItem[] = [
    mkItem("Warm-up", reasonFor(availableMinutes, split.warmup, WARMUP_VARIANTS[0]), split.warmup),
    mkItem(
      "Technical focus",
      reasonFor(availableMinutes, split.technical, TECHNICAL_BY_COMFORT[comfort][0].replace("the raga", ragaName || "the raga")),
      split.technical
    ),
    mkItem(
      `Raga/taal practice — ${ragaName || "your raga"}`,
      reasonFor(availableMinutes, split.ragaPractice, `Core practice time on ${ragaName || "your chosen raga"} — this is where today's actual raga work happens.`),
      split.ragaPractice
    ),
    mkItem("A little listening", reasonFor(availableMinutes, split.listening, LISTENING_VARIANTS[0]), split.listening),
  ];
  if (includeReflection) {
    items.push(mkItem("Reflection (optional)", "A minute at the end to note what felt stable and what to revisit — entirely optional, never scored.", 1));
  }
  return { date: todayKey(), isRestDay: false, isManual: false, items };
}

export function generateRestDayPlan(): DailyPlan {
  return {
    date: todayKey(),
    isRestDay: true,
    isManual: false,
    items: [
      mkItem(
        "Rest, or just listen",
        "A rest day is a real part of practice, not a lapse — no penalty for taking one. If you want to do something light, just listen to a recording you enjoy.",
        0
      ),
    ],
  };
}

export function emptyManualPlan(): DailyPlan {
  return { date: todayKey(), isRestDay: false, isManual: true, items: [] };
}

export function swapItem(item: PlanItem, comfort: Comfort): PlanItem {
  let pool: string[] | null = null;
  if (item.title === "Warm-up") pool = WARMUP_VARIANTS;
  else if (item.title === "A little listening") pool = LISTENING_VARIANTS;
  else if (item.title === "Technical focus") pool = TECHNICAL_BY_COMFORT[comfort];
  if (!pool || pool.length < 2) return item;
  const nextVariant = (item.variant + 1) % pool.length;
  // Some variant texts (e.g. the first listening suggestion) have their own
  // parenthetical aside, so grabbing from the first "(" would truncate the
  // new text instead of just keeping the trailing "(about N of your M min
  // today)" suffix reasonFor() appends — anchor on that suffix by shape instead.
  const suffixMatch = item.reason.match(/\(about \d+ of your \d+ min today\)$/);
  const reason = suffixMatch ? `${pool[nextVariant]} ${suffixMatch[0]}` : pool[nextVariant];
  return { ...item, variant: nextVariant, reason };
}
