import { beforeEach, describe, expect, it } from "vitest";
import { generateWeeklyReview } from "../weeklyReview";
import { addReflection } from "../reflections";
import type { DayHistoryEntry } from "../dailyPlanner";

const HISTORY_KEY = "sarema:daily_plan_history";

function seedHistory(entries: DayHistoryEntry[]) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
}

function dateNDaysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

describe("generateWeeklyReview", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("reports no data when there's no history and no reflections", () => {
    const review = generateWeeklyReview();
    expect(review.hasData).toBe(false);
    expect(review.activeDays).toBe(0);
    expect(review.restDays).toBe(0);
  });

  it("counts active and rest days separately", () => {
    seedHistory([
      { date: dateNDaysAgo(1), isRestDay: false, items: [] },
      { date: dateNDaysAgo(2), isRestDay: true, items: [] },
      { date: dateNDaysAgo(3), isRestDay: true, items: [] },
    ]);
    const review = generateWeeklyReview();
    expect(review.activeDays).toBe(1);
    expect(review.restDays).toBe(2);
    expect(review.hasData).toBe(true);
  });

  it("tallies which raga was actually practiced (active items only, by extracted raga name)", () => {
    seedHistory([
      {
        date: dateNDaysAgo(1),
        isRestDay: false,
        items: [
          { title: "Raga/taal practice — Yaman", status: "active", minutes: 12 },
          { title: "Warm-up", status: "active", minutes: 5 },
        ],
      },
      {
        date: dateNDaysAgo(2),
        isRestDay: false,
        items: [{ title: "Raga/taal practice — Yaman", status: "active", minutes: 10 }],
      },
      {
        date: dateNDaysAgo(3),
        isRestDay: false,
        items: [{ title: "Raga/taal practice — Bhairav", status: "skipped", minutes: 10 }],
      },
    ]);
    const review = generateWeeklyReview();
    expect(review.practicedSummary).toEqual(["Yaman — practiced 2 days this week."]);
  });

  it("flags an item skipped 3+ times as a pattern worth a look", () => {
    seedHistory(
      Array.from({ length: 3 }, (_, i) => ({
        date: dateNDaysAgo(i + 1),
        isRestDay: false,
        items: [{ title: "A little listening", status: "skipped" as const, minutes: 3 }],
      }))
    );
    const review = generateWeeklyReview();
    expect(review.patterns.some((p) => p.includes('"A little listening" was skipped 3 times'))).toBe(true);
  });

  it("does not flag a skip pattern below the threshold of 3", () => {
    seedHistory([
      { date: dateNDaysAgo(1), isRestDay: false, items: [{ title: "A little listening", status: "skipped", minutes: 3 }] },
      { date: dateNDaysAgo(2), isRestDay: false, items: [{ title: "A little listening", status: "skipped", minutes: 3 }] },
    ]);
    const review = generateWeeklyReview();
    expect(review.patterns.some((p) => p.includes("was skipped"))).toBe(false);
  });

  it("notes an unusually high number of rest days without penalizing it", () => {
    seedHistory(Array.from({ length: 3 }, (_, i) => ({ date: dateNDaysAgo(i + 1), isRestDay: true, items: [] })));
    const review = generateWeeklyReview();
    expect(review.patterns.some((p) => p.includes("3 rest days"))).toBe(true);
  });

  it("only looks back 7 days: older history is excluded entirely", () => {
    seedHistory([{ date: dateNDaysAgo(10), isRestDay: false, items: [{ title: "Raga/taal practice — Yaman", status: "active", minutes: 10 }] }]);
    const review = generateWeeklyReview();
    expect(review.activeDays).toBe(0);
    expect(review.practicedSummary).toEqual([]);
  });

  it("pulls comfortable/challenging notes from reflections, trimmed and capped at the most recent 4", () => {
    for (let i = 0; i < 5; i++) {
      addReflection("context", `stable ${i}`, `needs ${i}`, "next");
    }
    const review = generateWeeklyReview();
    expect(review.comfortable).toHaveLength(4);
    expect(review.comfortable).toEqual(["stable 1", "stable 2", "stable 3", "stable 4"]);
    expect(review.challenging).toEqual(["needs 1", "needs 2", "needs 3", "needs 4"]);
  });

  it("ignores reflections older than 7 days", () => {
    // addReflection always timestamps "now", so simulate an old one directly.
    const old = { id: "old1", context: "c", stable: "old stable", needsAttention: "old needs", nextTime: "", createdAt: Date.now() - 10 * 24 * 60 * 60 * 1000 };
    localStorage.setItem("sarema:reflections", JSON.stringify([old]));
    const review = generateWeeklyReview();
    expect(review.comfortable).toEqual([]);
    expect(review.hasData).toBe(false);
  });
});
