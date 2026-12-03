import { describe, expect, it } from "vitest";
import { fitAutomatic, fitCustom, fitUniform, moveItem, TICKS_PER_MATRA, type CustomTemplate } from "../rhythmEngine";
import { emptyRest } from "../musicModel";
import type { MusicNote } from "../musicModel";
import type { TaalDef } from "../../types/analysis";

const DADRA: TaalDef = { name: "Dadra", matras: 6, vibhags: [3, 3], taali: [1], khali: [4], bols: null };

function note(short: string, tiedExtra = 0): MusicNote {
  return { short, octave: 0, tiedExtra, ornament: null, phraseGroup: 0, source: "user", confidence: 1 };
}

describe("fitAutomatic", () => {
  it("gives one item per matra when counts match exactly", () => {
    const items = ["S", "R", "G", "M", "P", "D"].map((s) => note(s));
    const result = fitAutomatic(items, DADRA, 1);
    expect(result.matras).toHaveLength(6);
    result.matras.forEach((m, i) => expect(m.items).toEqual([items[i]]));
  });

  it("front-loads extra items onto the earliest matras when items outnumber matras", () => {
    const items = Array.from({ length: 8 }, (_, i) => note(String(i)));
    const result = fitAutomatic(items, DADRA, 1); // 8 items, 6 matras -> first 2 matras get 2 each
    expect(result.matras.map((m) => m.items.length)).toEqual([2, 2, 1, 1, 1, 1]);
  });

  it("fills matras with no assigned item with a placeholder rest", () => {
    const items = [note("S"), note("R")];
    const result = fitAutomatic(items, DADRA, 1); // 2 items, 6 matras
    const counts = result.matras.map((m) => m.items.length);
    expect(counts.every((c) => c === 1)).toBe(true); // every matra has exactly 1 slot (item or rest)
    expect(result.matras[2].items[0].short).toBeNull();
  });

  it("marks sam, taali, and khali roles from the taal definition, repeating per avartan", () => {
    const items = Array.from({ length: 12 }, (_, i) => note(String(i)));
    const result = fitAutomatic(items, DADRA, 2); // 2 avartans of 6 matras
    expect(result.matras[0].role).toBe("sam");
    expect(result.matras[3].role).toBe("khali");
    expect(result.matras[6].role).toBe("sam"); // second avartan's matra 1
    expect(result.matras[9].role).toBe("khali");
  });

  it("returns an empty result for no items", () => {
    expect(fitAutomatic([], DADRA, 1)).toEqual({ mode: "automatic", matras: [], notes: [], warnings: [] });
  });

  it("warns when a tied note rings across the sam of the next avartan", () => {
    const items = [note("S"), note("R"), note("G"), note("M"), note("P"), note("D", 1)];
    const result = fitAutomatic(items, DADRA, 2);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings[0]).toContain("rings across the sam");
  });
});

describe("fitUniform", () => {
  it("splits total ticks evenly across all items regardless of the matra grid", () => {
    const items = [note("S"), note("R"), note("G")];
    const result = fitUniform(items, DADRA, 1); // 6 matras * 48 ticks = 288 ticks / 3 items = 96 each
    expect(result.notes.map((n) => n.tickDuration)).toEqual([96, 96, 96]);
    expect(result.notes.map((n) => n.tickStart)).toEqual([0, 96, 192]);
  });

  it("gives a tied note proportionally more ticks than an untied one", () => {
    const items = [note("S", 1), note("R")]; // weights 2:1 of 6*48=288 ticks
    const result = fitUniform(items, DADRA, 1);
    expect(result.notes[0].tickDuration).toBe(192);
    expect(result.notes[1].tickDuration).toBe(96);
  });
});

describe("moveItem", () => {
  it("moves an item from one matra to another, leaving a rest behind", () => {
    const matras = [
      { role: "sam" as const, items: [note("S")] },
      { role: "none" as const, items: [emptyRest()] },
    ];
    const next = moveItem(matras, 0, 0, 1);
    expect(next[0].items).toEqual([emptyRest()]);
    expect(next[1].items).toEqual([note("S")]);
  });

  it("replaces a lone placeholder rest in the destination rather than appending beside it", () => {
    const matras = [
      { role: "sam" as const, items: [note("S"), note("R")] },
      { role: "none" as const, items: [emptyRest()] },
    ];
    const next = moveItem(matras, 0, 1, 1);
    expect(next[1].items).toEqual([note("R")]);
  });

  it("is a no-op when moving within the same matra", () => {
    const matras = [{ role: "sam" as const, items: [note("S")] }];
    expect(moveItem(matras, 0, 0, 0)).toBe(matras);
  });
});

describe("fitCustom", () => {
  it("applies a template exactly when its matra count and note total both match", () => {
    const items = [note("S"), note("R"), note("G"), note("M")];
    const template: CustomTemplate = { name: "t", taalName: "Dadra", counts: [2, 0, 1, 0, 1, 0] };
    const result = fitCustom(items, DADRA, 1, template);
    expect(result.matras.map((m) => m.items.length)).toEqual([2, 1, 1, 1, 1, 1]);
    expect(result.warnings).toEqual([]);
  });

  it("warns and rescales when the template's note total doesn't match the phrase", () => {
    const items = [note("S"), note("R")];
    const template: CustomTemplate = { name: "t", taalName: "Dadra", counts: [1, 1, 1, 1, 1, 1] }; // expects 6 notes
    const result = fitCustom(items, DADRA, 1, template);
    expect(result.warnings.some((w) => w.includes("rescaled"))).toBe(true);
    const total = result.matras.reduce((sum, m) => sum + m.items.filter((it) => it.short !== null).length, 0);
    expect(total).toBeLessThanOrEqual(items.length);
  });

  it("warns and stretches when the template was saved for a different number of matras", () => {
    const items = Array.from({ length: 6 }, (_, i) => note(String(i)));
    const template: CustomTemplate = { name: "t", taalName: "Teentaal", counts: Array(16).fill(0).map((_, i) => (i < 6 ? 1 : 0)) };
    const result = fitCustom(items, DADRA, 1, template);
    expect(result.warnings.some((w) => w.includes("stretched"))).toBe(true);
    expect(result.matras).toHaveLength(6);
  });
});

describe("TICKS_PER_MATRA", () => {
  it("divides cleanly by the densities this app actually uses", () => {
    for (const d of [2, 3, 4, 6, 8, 12, 16]) {
      expect(TICKS_PER_MATRA % d).toBe(0);
    }
  });
});
