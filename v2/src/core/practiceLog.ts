/**
 * A small local log of practice sessions: powers the streak on Today,
 * the week dots, and the per-swar accuracy that Ear training and Riyaz show.
 */
const KEY = "sarema2:practice-log";

export interface PracticeEntry {
  at: number;
  kind: "riyaz" | "ear" | "routine" | "lesson";
  seconds: number;
  raga?: string;
  exercise?: string;
  /** pitch class → [in sur, total] */
  stats?: Record<number, [number, number]>;
}

export function readLog(): PracticeEntry[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function logPractice(e: Omit<PracticeEntry, "at">) {
  if (e.seconds < 5) return;
  const log = readLog();
  log.push({ ...e, at: Date.now() });
  try {
    localStorage.setItem(KEY, JSON.stringify(log.slice(-2000)));
  } catch {
    /* full */
  }
  window.dispatchEvent(new Event("sarema:practice-logged"));
}

const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Minutes practised on each of the last 7 days (oldest first) and today's total. */
export function week(now = Date.now()): { label: string; minutes: number; today: boolean }[] {
  const log = readLog();
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const t = now - i * 86400000;
    const k = dayKey(t);
    const secs = log.filter((e) => dayKey(e.at) === k).reduce((a, e) => a + e.seconds, 0);
    out.push({ label: new Date(t).toLocaleDateString(undefined, { weekday: "narrow" }), minutes: Math.round(secs / 60), today: i === 0 });
  }
  return out;
}

/** Consecutive days (ending today or yesterday) with at least 5 minutes. */
export function streak(now = Date.now()): number {
  const log = readLog();
  const mins = new Map<string, number>();
  for (const e of log) mins.set(dayKey(e.at), (mins.get(dayKey(e.at)) ?? 0) + e.seconds / 60);
  let n = 0;
  let i = (mins.get(dayKey(now)) ?? 0) >= 5 ? 0 : 1;
  for (; ; i++) {
    if ((mins.get(dayKey(now - i * 86400000)) ?? 0) >= 5) n++;
    else break;
  }
  return n;
}

/** All-time sur accuracy per swar from riyaz sessions. */
export function swarAccuracy(): Record<number, [number, number]> {
  const acc: Record<number, [number, number]> = {};
  for (const e of readLog())
    for (const [k, [ok, tot]] of Object.entries(e.stats ?? {})) {
      const a = acc[Number(k)] ?? [0, 0];
      acc[Number(k)] = [a[0] + ok, a[1] + tot];
    }
  return acc;
}
