/** Ch.49: a weekly practice review, built with plain rules from the
 * daily-planner history (Ch.48) and post-session reflections (Ch.42) — no
 * LLM, and deliberately never a score or a grade, just a short, specific,
 * encouraging summary the learner can act on or ignore. */
import { loadPlanHistory, type DayHistoryEntry } from "./dailyPlanner";
import { loadReflections } from "./reflections";

export interface WeeklyReview {
  hasData: boolean;
  activeDays: number;
  restDays: number;
  practicedSummary: string[];
  patterns: string[];
  comfortable: string[];
  challenging: string[];
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function extractRagaName(title: string): string | null {
  const match = title.match(/^Raga\/taal practice — (.+)$/);
  return match ? match[1] : null;
}

export function generateWeeklyReview(): WeeklyReview {
  const history: DayHistoryEntry[] = loadPlanHistory(7);
  const cutoff = Date.now() - SEVEN_DAYS_MS;
  const reflections = loadReflections().filter((r) => r.createdAt >= cutoff);

  const activeDays = history.filter((h) => !h.isRestDay).length;
  const restDays = history.filter((h) => h.isRestDay).length;

  const ragaTally = new Map<string, number>();
  const skipTally = new Map<string, number>();
  for (const day of history) {
    for (const item of day.items) {
      const raga = extractRagaName(item.title);
      if (item.status === "active" && raga) {
        ragaTally.set(raga, (ragaTally.get(raga) ?? 0) + 1);
      }
      if (item.status === "skipped") {
        skipTally.set(item.title, (skipTally.get(item.title) ?? 0) + 1);
      }
    }
  }

  const practicedSummary: string[] = [];
  for (const [raga, count] of ragaTally) {
    practicedSummary.push(`${raga} — practiced ${count} day${count === 1 ? "" : "s"} this week.`);
  }
  if (practicedSummary.length === 0 && activeDays > 0) {
    practicedSummary.push(`${activeDays} practice day${activeDays === 1 ? "" : "s"} logged this week.`);
  }

  const patterns: string[] = [];
  for (const [title, count] of skipTally) {
    if (count >= 3) {
      patterns.push(`"${title}" was skipped ${count} times this week — worth a look if that wasn't on purpose.`);
    }
  }
  if (activeDays === 0 && restDays === 0) {
    patterns.push("No plan activity logged this week yet — nothing to flag, just an observation.");
  } else if (restDays >= 3) {
    patterns.push(`${restDays} rest days this week — completely fine, just noting it since it's more than usual.`);
  }

  const comfortable = reflections.map((r) => r.stable.trim()).filter(Boolean).slice(-4);
  const challenging = reflections.map((r) => r.needsAttention.trim()).filter(Boolean).slice(-4);

  return {
    hasData: history.length > 0 || reflections.length > 0,
    activeDays,
    restDays,
    practicedSummary,
    patterns,
    comfortable,
    challenging,
  };
}
