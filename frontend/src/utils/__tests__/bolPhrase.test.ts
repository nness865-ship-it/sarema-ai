import { describe, expect, it } from "vitest";
import { parseBolPhrase, serializeBolPhrase } from "../bolPhrase";

describe("parseBolPhrase", () => {
  it("parses space-separated bols, matched case-insensitively", () => {
    const { items, unmatched } = parseBolPhrase("Dha Ge Na");
    expect(items.map((i) => i.short)).toEqual(["dha", "ge", "na"]);
    expect(unmatched).toEqual([]);
  });

  it("treats '-' and '—' as rests on the current phrase group", () => {
    const { items } = parseBolPhrase("dha - ta —");
    expect(items.map((i) => i.short)).toEqual(["dha", null, "ta", null]);
    expect(items.every((i) => i.phraseGroup === 0)).toBe(true);
  });

  it("treats ',' as a rest that also advances the phrase group", () => {
    const { items } = parseBolPhrase("dha , ta");
    expect(items.map((i) => ({ short: i.short, phraseGroup: i.phraseGroup }))).toEqual([
      { short: "dha", phraseGroup: 0 },
      { short: null, phraseGroup: 0 },
      { short: "ta", phraseGroup: 1 },
    ]);
  });

  it("accepts a ',' with no surrounding spaces, same as parseBolText's vibhag separator", () => {
    const { items } = parseBolPhrase("dha,ta");
    expect(items.map((i) => i.short)).toEqual(["dha", null, "ta"]);
  });

  it("adds trailing tilde runs as tiedExtra on the previous item", () => {
    const { items } = parseBolPhrase("dha ~~ ta");
    expect(items[0].tiedExtra).toBe(2);
    expect(items[1].short).toBe("ta");
  });

  it("treats a leading tilde run (nothing to tie to) as unmatched", () => {
    const { items, unmatched } = parseBolPhrase("~~ dha");
    expect(unmatched).toEqual(["~~"]);
    expect(items.map((i) => i.short)).toEqual(["dha"]);
  });

  it("collects unrecognized words as unmatched without stopping the parse", () => {
    const { items, unmatched } = parseBolPhrase("dha zzz ta");
    expect(items.map((i) => i.short)).toEqual(["dha", "ta"]);
    expect(unmatched).toEqual(["zzz"]);
  });

  it("parses a multi-stroke composite bol as a single token", () => {
    const { items, unmatched } = parseBolPhrase("tirakita");
    expect(items.map((i) => i.short)).toEqual(["tirakita"]);
    expect(unmatched).toEqual([]);
  });

  it("every parsed item has octave 0, since bols have no octave", () => {
    const { items } = parseBolPhrase("dha ge na");
    expect(items.every((i) => i.octave === 0)).toBe(true);
  });

  it("returns empty items and unmatched for blank input", () => {
    expect(parseBolPhrase("")).toEqual({ items: [], unmatched: [] });
    expect(parseBolPhrase("   ")).toEqual({ items: [], unmatched: [] });
  });
});

describe("serializeBolPhrase", () => {
  it("round-trips a parsed phrase back to its labeled text form", () => {
    const { items } = parseBolPhrase("dha ge na");
    expect(serializeBolPhrase(items)).toBe("Dha Ge Na");
  });

  it("renders a rest right before a phrase-group boundary as a comma, otherwise a dash", () => {
    const { items } = parseBolPhrase("dha , ta - na");
    expect(serializeBolPhrase(items)).toBe("Dha , Ta - Na");
  });

  it("renders tiedExtra as trailing tildes", () => {
    const { items } = parseBolPhrase("dha ~~~");
    expect(serializeBolPhrase(items)).toBe("Dha ~~~");
  });

  it("returns an empty string for an empty phrase", () => {
    expect(serializeBolPhrase([])).toBe("");
  });
});
