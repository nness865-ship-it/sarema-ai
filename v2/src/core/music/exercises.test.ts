import { describe, expect, it } from "vitest";
import { RAGAS, ladder, noteText, ragaById, resolveAroh, resolveAvroh, resolvePhrase } from "./ragas";
import { REST, drillPhrases, exercisesFor, extendSeed, paltaUnits, parseSargam, permutations, tihai, toLines } from "./exercises";

describe("raga octaves", () => {
  it("Yaman's aroha starts from mandra Ni and ends on taar Sa", () => {
    expect(resolveAroh(["11", "2", "4", "6", "9", "11", "0"])).toEqual([-1, 2, 4, 6, 9, 11, 12]);
    expect(resolveAvroh(["0", "11", "9", "6", "4", "2", "0"])).toEqual([12, 11, 9, 6, 4, 2, 0]);
  });

  it("phrases follow the nearest octave", () => {
    expect(resolvePhrase(["11", "2", "4", "2", "0", "11", "9", "0"])).toEqual([-1, 2, 4, 2, 0, -1, -3, 0]);
    expect(resolvePhrase(["3", "1", "0", "10L", "0"])).toEqual([3, 1, 0, -2, 0]);
  });

  it("every raga's aroha rises and avaroha falls, Sa to Sa", () => {
    for (const r of RAGAS) {
      for (let i = 1; i < r.aroh.length; i++) expect(r.aroh[i]).toBeGreaterThan(r.aroh[i - 1]);
      for (let i = 1; i < r.avroh.length; i++) expect(r.avroh[i]).toBeLessThan(r.avroh[i - 1]);
      expect(r.aroh.at(-1)).toBe(12);
      expect(r.avroh.at(-1)).toBe(0);
    }
  });

  it("writes octave dots", () => {
    expect(noteText(-1)).toBe("Ṇ");
    expect(noteText(12)).toBe("Ṡ");
  });
});

describe("exercises", () => {
  const yaman = ragaById("yaman");
  const bhupali = ragaById("bhupali");

  it("ladders only use the raga's notes", () => {
    expect(ladder(bhupali, 0, 12, "up")).toEqual([0, 2, 4, 7, 9, 12]);
    // Yaman skips Pa going up (N R G M' D N S') but uses it coming down
    expect(ladder(yaman, -1, 12, "up")).toEqual([-1, 0, 2, 4, 6, 9, 11, 12]);
    expect(ladder(yaman, -1, 12, "down")).toEqual([12, 11, 9, 7, 6, 4, 2, 0, -1]);
  });

  it("pairs run up and back down", () => {
    const { up, down } = paltaUnits(bhupali, 0, 12, [0, 1]);
    expect(up).toEqual([[0, 2], [2, 4], [4, 7], [7, 9], [9, 12]]);
    expect(down[0]).toEqual([12, 9]);
    expect(down.at(-1)).toEqual([2, 0]);
  });

  it("builds a full set for every raga", () => {
    for (const r of RAGAS) {
      const ex = exercisesFor(r, "1");
      expect(ex.length).toBeGreaterThan(25);
      for (const e of ex) for (const t of [...e.up.flat(), ...e.down.flat()]) if (typeof t === "number") expect(r.upSet.has(((t % 12) + 12) % 12) || r.downSet.has(((t % 12) + 12) % 12)).toBe(true);
    }
  });

  it("splits into lines without breaking a unit", () => {
    const ex = exercisesFor(bhupali, "1").find((e) => e.id === "triplets")!;
    const lines = toLines(ex, 8);
    for (const l of lines) expect(l.length % 3).toBe(0);
    expect(toLines(ex, "whole")).toHaveLength(2);
  });

  it("parses typed sargam", () => {
    expect(parseSargam("N. R G m - P").tokens).toEqual([-1, 2, 4, 6, null, 7]);
    expect(parseSargam("M m").tokens).toEqual([5, 6]);
    expect(parseSargam("S S' S.").tokens).toEqual([0, 12, -12]);
    expect(parseSargam("S X").error).toMatch(/isn't a swar/);
  });

  it("extends a seed into a palta", () => {
    const res = extendSeed(bhupali, [0, 2, 4], 0, 12)!;
    expect(res.up[0]).toEqual([0, 2, 4]);
    expect(res.up[1]).toEqual([2, 4, 7]);
    expect(extendSeed(bhupali, [0, 5], 0, 12)).toBeNull(); // Ma isn't in Bhupali
  });
});

describe("more exercises", () => {
  const yaman = ragaById("yaman");
  it("merukhand lists every ordering", () => {
    expect(permutations([1, 2, 3])).toHaveLength(6);
    expect(new Set(permutations([1, 2, 3, 4]).map(String)).size).toBe(24);
  });

  it("a tihai lands its last note on the next sam", () => {
    for (const [matras, laya] of [[16, 2], [12, 2], [10, 2], [7, 2], [6, 4], [8, 1]]) {
      const t = tihai([0, 2, 4, 7, 9], matras, laya)!;
      expect(t).not.toBeNull();
      expect(t.length).toBe(matras * laya + 1);
      expect(typeof t[t.length - 1]).toBe("number");
      // three identical phrases
      const notes = t.filter((x) => typeof x === "number");
      expect(notes.length % 3).toBe(0);
    }
    expect(tihai([0, 2, 4], 16, 2)![0]).toBe(REST);
  });

  it("drill phrases follow the raga and change with the seed", () => {
    const a = drillPhrases(yaman, -1, 12, 1);
    const b = drillPhrases(yaman, -1, 12, 2);
    expect(a).toHaveLength(8);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
    for (const ph of a) for (const n of ph) if (typeof n === "number") expect(yaman.upSet.has(((n % 12) + 12) % 12) || yaman.downSet.has(((n % 12) + 12) % 12)).toBe(true);
  });

  it("tihais fit the chosen taal", () => {
    const ex = exercisesFor(yaman, "1", { matras: 7, seed: 3 }).find((e) => e.id === "tihai-pakad");
    expect(ex!.up[0].length).toBe(15);
  });
});
