import { describe, expect, it } from "vitest";
import { findSimilarPhrases, type CorpusPhrase } from "../originalityCheck";
import type { MusicNote } from "../musicModel";

function notes(...shorts: (string | null)[]): MusicNote[] {
  return shorts.map((short) => ({ short, octave: 0, tiedExtra: 0, ornament: null, phraseGroup: 0, source: "user", confidence: 1 }));
}

describe("findSimilarPhrases", () => {
  const aroh: CorpusPhrase = { label: "Aroh", shorts: ["Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni", "Sa"] };
  const pakad: CorpusPhrase = { label: "Pakad", shorts: ["Ni", "Re", "Ga", "Ma", "Dha", "Ni", "Sa"] };

  it("finds no match when the run is below the minimum length of 4", () => {
    const result = findSimilarPhrases(notes("Sa", "Re", "Ga"), [aroh]);
    expect(result).toEqual([]);
  });

  it("flags a matching run of exactly the minimum length", () => {
    const result = findSimilarPhrases(notes("Sa", "Re", "Ga", "Ma"), [aroh]);
    expect(result).toHaveLength(1);
    expect(result[0].label).toBe("Aroh");
    expect(result[0].runLength).toBe(4);
  });

  it("reports the matched notes with their display names, not raw short codes", () => {
    const result = findSimilarPhrases(notes("Sa", "Re", "Ga", "Ma"), [aroh]);
    expect(result[0].matchedDisplay).toEqual(["Sa", "Shuddha Re", "Shuddha Ga", "Shuddha Ma"]);
  });

  it("finds the longest common run even when it's in the middle of a longer phrase", () => {
    const result = findSimilarPhrases(notes("Pa", "Pa", "Re", "Ga", "Ma", "Dha", "Pa", "Pa"), [pakad]);
    expect(result[0].runLength).toBe(4); // Re-Ga-Ma-Dha
  });

  it("checks against every corpus phrase and sorts matches by run length, longest first", () => {
    const result = findSimilarPhrases(notes("Sa", "Re", "Ga", "Ma", "Dha", "Ni", "Sa"), [aroh, pakad]);
    expect(result.map((m) => m.label)).toEqual(["Pakad", "Aroh"]);
    expect(result[0].runLength).toBe(6); // Re-Ga-Ma-Dha-Ni-Sa, shared with pakad
    expect(result[1].runLength).toBe(4); // Sa-Re-Ga-Ma, shared with aroh
  });

  it("ignores rest placeholders (null shorts) when matching", () => {
    const result = findSimilarPhrases(notes("Sa", null, "Re", "Ga", "Ma"), [aroh]);
    expect(result[0].runLength).toBe(4);
  });

  it("returns an empty array for an empty phrase or an all-rest phrase", () => {
    expect(findSimilarPhrases([], [aroh])).toEqual([]);
    expect(findSimilarPhrases(notes(null, null), [aroh])).toEqual([]);
  });

  it("returns an empty array when the corpus itself is empty", () => {
    expect(findSimilarPhrases(notes("Sa", "Re", "Ga", "Ma"), [])).toEqual([]);
  });
});
