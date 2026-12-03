import { beforeEach, describe, expect, it } from "vitest";
import { generatePlan, swapItem } from "../dailyPlanner";

describe("daily planner", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("splits available minutes into warm-up, technical, raga practice, and listening", () => {
    const plan = generatePlan({ availableMinutes: 30, comfort: "ok", ragaName: "Yaman", includeReflection: false });
    expect(plan.items.map((i) => i.title)).toEqual(["Warm-up", "Technical focus", "Raga/taal practice — Yaman", "A little listening"]);
    const total = plan.items.reduce((sum, i) => sum + i.minutes, 0);
    expect(total).toBeLessThanOrEqual(30);
  });

  it("swapping a listening-item variant keeps the real suffix intact, with no stray parenthesis", () => {
    const plan = generatePlan({ availableMinutes: 20, comfort: "ok", ragaName: "Yaman", includeReflection: false });
    const listening = plan.items.find((i) => i.title === "A little listening")!;
    // Variant 0's own text contains a parenthetical aside; swapping away from
    // it must not mistake that for the "(about N of M min today)" suffix.
    expect(listening.reason).toContain("(This app doesn't host audio");

    const swapped = swapItem(listening, "ok");
    expect(swapped.variant).toBe(1);
    expect(swapped.reason).toMatch(/\(about \d+ of your \d+ min today\)$/);
    expect(swapped.reason).not.toContain("deliberate gap");
    expect(swapped.reason.startsWith("Listen back to your own last recording")).toBe(true);
  });

  it("swapping back and forth between both listening variants is stable", () => {
    const plan = generatePlan({ availableMinutes: 20, comfort: "ok", ragaName: "Yaman", includeReflection: false });
    const listening = plan.items.find((i) => i.title === "A little listening")!;
    const once = swapItem(listening, "ok");
    const twice = swapItem(once, "ok");
    expect(twice.variant).toBe(0);
    expect(twice.reason).toContain("(This app doesn't host audio");
    expect(twice.reason).toMatch(/\(about \d+ of your \d+ min today\)$/);
    // the embedded aside must appear exactly once, not accumulate on each swap
    expect(twice.reason.split("deliberate gap").length - 1).toBe(1);
  });
});
