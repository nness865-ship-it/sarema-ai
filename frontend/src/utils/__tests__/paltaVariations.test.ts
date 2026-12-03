import { describe, expect, it } from "vitest";
import { generateTaanFromSeed, paltaRun } from "../paltaVariations";
import type { MusicNote } from "../musicModel";

function note(short: string | null, octave = 0): MusicNote {
  return { short, octave, tiedExtra: 0, ornament: "meend", phraseGroup: 99, source: "user", confidence: 1 };
}

function shorts(notes: MusicNote[]): (string | null)[] {
  return notes.map((n) => n.short);
}

describe("paltaRun", () => {
  it("turns each 3-note sliding window into a 4-note group (i, i+1, i+2, i+1)", () => {
    const result = paltaRun([note("Sa"), note("Re"), note("Ga"), note("Ma"), note("Pa")]);
    expect(shorts(result)).toEqual([
      "Sa", "Re", "Ga", "Re",
      "Re", "Ga", "Ma", "Ga",
      "Ga", "Ma", "Pa", "Ma",
    ]);
  });

  it("produces nothing for fewer than 3 notes", () => {
    expect(paltaRun([note("Sa"), note("Re")])).toEqual([]);
    expect(paltaRun([])).toEqual([]);
  });

  it("produces exactly one group for exactly 3 notes", () => {
    const result = paltaRun([note("Sa"), note("Re"), note("Ga")]);
    expect(shorts(result)).toEqual(["Sa", "Re", "Ga", "Re"]);
  });
});

describe("generateTaanFromSeed", () => {
  it("builds an ascending palta run followed by a descending one over the reversed seed", () => {
    const seed = [note("Sa"), note("Re"), note("Ga"), note("Ma")];
    const result = generateTaanFromSeed(seed);
    const ascending = paltaRun(seed);
    const descending = paltaRun([...seed].reverse());
    expect(shorts(result)).toEqual([...shorts(ascending), ...shorts(descending)]);
  });

  it("drops rests from the seed before running the palta turn", () => {
    const seed = [note("Sa"), note(null), note("Re"), note("Ga"), note("Ma")];
    const result = generateTaanFromSeed(seed);
    expect(result.every((n) => n.short !== null)).toBe(true);
  });

  it("re-tags every emitted note as AI-generated with a renumbered, continuous phraseGroup", () => {
    const seed = [note("Sa"), note("Re"), note("Ga"), note("Ma")];
    const result = generateTaanFromSeed(seed);
    expect(result.every((n) => n.source === "ai")).toBe(true);
    expect(result.map((n) => n.phraseGroup)).toEqual(result.map((_, i) => i));
  });

  it("carries octave and ornament over from the seed note", () => {
    const seed = [note("Sa", 1), note("Re", -1), note("Ga", 0)];
    const result = generateTaanFromSeed(seed);
    expect(result[0].octave).toBe(1);
    expect(result.every((n) => n.ornament === "meend")).toBe(true);
  });

  it("returns an empty array when the seed has fewer than 3 real notes", () => {
    expect(generateTaanFromSeed([note("Sa"), note("Re")])).toEqual([]);
    expect(generateTaanFromSeed([note("Sa"), note(null), note("Re")])).toEqual([]);
  });
});
