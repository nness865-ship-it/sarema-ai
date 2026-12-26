import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/riyaz/store", () => ({ useRiyaz: { getState: () => ({}) } }));
vi.mock("@/app/routes", () => ({ useNav: { getState: () => ({ go: () => {} }) } }));
vi.mock("@/core/practiceLog", () => ({ logPractice: () => {} }));

import { READY_MADE, minutesOf } from "./routines";
import { exercisesFor } from "@/core/music/exercises";
import { ragaById, RAGAS } from "@/core/music/ragas";
import { taalById } from "@/core/music/taal";

describe("ready-made routines", () => {
  it("every part points at an exercise that exists in its raga, range and taal", () => {
    for (const r of READY_MADE) {
      let raga = "yaman";
      let range: "1" | "1.5" | "2" = "1";
      let taal = "teentaal";
      for (const s of r.steps) {
        if (s.ragaId) raga = s.ragaId;
        if (s.settings?.range) range = s.settings.range;
        if (s.settings?.taalId) taal = s.settings.taalId;
        expect(RAGAS.some((x) => x.id === raga), `${r.id}: raga ${raga}`).toBe(true);
        const ids = exercisesFor(ragaById(raga), range, { matras: taalById(taal).matras, seed: 1 }).map((e) => e.id);
        expect(ids, `${r.id} → ${s.title} (${s.exerciseId} in ${raga})`).toContain(s.exerciseId);
      }
    }
  });

  it("has a real range of lengths, including long intense sessions", () => {
    const mins = READY_MADE.map(minutesOf);
    expect(Math.min(...mins)).toBeLessThanOrEqual(5);
    expect(Math.max(...mins)).toBeGreaterThanOrEqual(90);
    expect(READY_MADE.filter((r) => r.tags.includes("Intense")).length).toBeGreaterThanOrEqual(10);
    expect(new Set(READY_MADE.map((r) => r.id)).size).toBe(READY_MADE.length);
  });
});
