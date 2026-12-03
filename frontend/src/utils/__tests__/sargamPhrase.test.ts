import { describe, expect, it } from "vitest";
import { parseSargamPhrase } from "../sargamPhrase";

describe("parseSargamPhrase", () => {
  it("parses shuddha swars by single letter", () => {
    const { items, unmatched } = parseSargamPhrase("S R G M P D N");
    expect(unmatched).toEqual([]);
    expect(items.map((i) => i.short)).toEqual(["Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni"]);
    expect(items.every((i) => i.octave === 0)).toBe(true);
  });

  it("parses komal/tivra swars by lowercase letter", () => {
    const { items } = parseSargamPhrase("r g m d n");
    expect(items.map((i) => i.short)).toEqual(["Re_komal", "Ga_komal", "Ma_tivra", "Dha_komal", "Ni_komal"]);
  });

  it("accepts full sargam words as well as single letters", () => {
    const { items } = parseSargamPhrase("Sa Re ga");
    expect(items.map((i) => i.short)).toEqual(["Sa", "Re", "Ga_komal"]);
  });

  it("shifts octave down for leading dots and up for trailing dots", () => {
    const { items } = parseSargamPhrase(".S S S.");
    expect(items.map((i) => i.octave)).toEqual([-1, 0, 1]);
  });

  it("stacks multiple dots into multiple octaves", () => {
    const { items } = parseSargamPhrase("..S S..");
    expect(items.map((i) => i.octave)).toEqual([-2, 2]);
  });

  it("treats , and - as explicit rests and advances phraseGroup only on ,", () => {
    const { items } = parseSargamPhrase("S , R - G");
    expect(items.map((i) => i.short)).toEqual(["Sa", null, "Re", null, "Ga"]);
    expect(items.map((i) => i.phraseGroup)).toEqual([0, 0, 1, 1, 1]);
  });

  it("splits a comma glued directly onto a note into its own rest token", () => {
    const { items } = parseSargamPhrase("P,");
    expect(items.map((i) => i.short)).toEqual(["Pa", null]);
  });

  it("ties a run of ~ onto the preceding note's tiedExtra", () => {
    const { items } = parseSargamPhrase("S ~~ R ~");
    expect(items[0].short).toBe("Sa");
    expect(items[0].tiedExtra).toBe(2);
    expect(items[1].short).toBe("Re");
    expect(items[1].tiedExtra).toBe(1);
  });

  it("reports an unrecognized letter and a leading ~ with nothing before it as unmatched", () => {
    const { items, unmatched } = parseSargamPhrase("~ S Z");
    expect(unmatched).toEqual(["~", "Z"]);
    expect(items.map((i) => i.short)).toEqual(["Sa"]);
  });

  it("returns empty output for an empty phrase", () => {
    const { items, unmatched } = parseSargamPhrase("   ");
    expect(items).toEqual([]);
    expect(unmatched).toEqual([]);
  });
});
