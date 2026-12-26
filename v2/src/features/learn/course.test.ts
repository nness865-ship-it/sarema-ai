import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/riyaz/store", () => ({ useRiyaz: { getState: () => ({}) } }));
vi.mock("@/app/routes", () => ({ useNav: { getState: () => ({ go: () => {} }) } }));

import { LEVELS, allLessons, absent, ragaLessons } from "./course";
import { placementLevel } from "./progress";
import { exercisesFor } from "@/core/music/exercises";
import { RAGAS, ragaById } from "@/core/music/ragas";
import { taalById, TAALS } from "@/core/music/taal";

describe("course", () => {
  const lessons = LEVELS.flatMap((l) => allLessons(l).map((x) => x.lesson));

  it("has unique lesson ids and three levels of real size", () => {
    expect(new Set(lessons.map((l) => l.id)).size).toBe(lessons.length);
    for (const l of LEVELS) expect(allLessons(l).length).toBeGreaterThanOrEqual(8);
  });

  it("every riyaz step opens an exercise that exists in its raga, range and taal", () => {
    for (const l of lessons)
      for (const s of l.steps) {
        if (s.k !== "riyaz") continue;
        const taal = s.settings?.taalId ?? "teentaal";
        const range = s.settings?.range ?? "1";
        expect(RAGAS.some((r) => r.id === s.ragaId), `${l.id}: raga ${s.ragaId}`).toBe(true);
        expect(TAALS.some((t) => t.id === taal), `${l.id}: taal ${taal}`).toBe(true);
        const ids = exercisesFor(ragaById(s.ragaId), range, { matras: taalById(taal).matras, seed: 1 }).map((e) => e.id);
        expect(ids, `${l.id} → ${s.exerciseId} in ${s.ragaId}`).toContain(s.exerciseId);
      }
  });

  it("questions are well formed", () => {
    for (const l of lessons)
      for (const s of l.steps) {
        if (s.k === "quiz") {
          expect(s.a, `${l.id}: ${s.q}`).toBeGreaterThanOrEqual(0);
          expect(s.a).toBeLessThan(s.opts.length);
          expect(new Set(s.opts).size, `${l.id}: duplicate options in "${s.q}"`).toBe(s.opts.length);
        }
        if (s.k === "ear") expect(s.pool.length).toBeGreaterThanOrEqual(3);
        if (s.k === "sing" || s.k === "listen") expect(s.notes.length).toBeGreaterThan(0);
      }
  });

  it("generated raga lessons work for every raga", () => {
    for (const r of RAGAS) {
      const ls = ragaLessons(r.id);
      for (const s of ls.flatMap((l) => l.steps)) if (s.k === "quiz") expect(s.opts[s.a]).toBeTruthy();
      for (const g of absent(r)) expect(["Re", "Ga", "Ma", "Pa", "Dha", "Ni"]).toContain(g);
    }
    expect(absent(ragaById("bhupali"))).toEqual(["Ma", "Ni"]);
    expect(absent(ragaById("marwa"))).toEqual(["Pa"]);
    expect(absent(ragaById("yaman"))).toEqual([]);
  });

  it("placement maps scores to levels", () => {
    expect(placementLevel({ steadiness: 8, scaleCents: 10, ear: 6, earOf: 6 })).toBe("sadhana");
    expect(placementLevel({ steadiness: 20, scaleCents: 25, ear: 4, earOf: 6 })).toBe("abhyaas");
    expect(placementLevel({ steadiness: 40, scaleCents: 45, ear: 2, earOf: 6 })).toBe("shuruaat");
    expect(placementLevel({ steadiness: null, scaleCents: null, ear: 6, earOf: 6 })).toBe("sadhana");
  });
});
