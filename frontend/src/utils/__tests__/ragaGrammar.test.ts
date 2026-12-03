import { describe, expect, it } from "vitest";
import { findGrammarConflicts } from "../ragaGrammar";
import { parseSargamPhrase } from "../sargamPhrase";

describe("findGrammarConflicts", () => {
  it("returns nothing when every note is in the raga's allowed set", () => {
    const { items } = parseSargamPhrase("S R G M P D N");
    const yamanLike = new Set(["Sa", "Re", "Ga", "Ma_tivra", "Pa", "Dha", "Ni"]);
    // deliberately swap Ma for Ma_tivra absence below to show a real conflict case too
    const allowed = new Set(["Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni"]);
    expect(findGrammarConflicts(items, allowed)).toEqual([]);
    expect(findGrammarConflicts(items, yamanLike)).not.toEqual([]);
  });

  it("flags a swar outside the allowed set, deduplicated and with its display name", () => {
    const { items } = parseSargamPhrase("S g g M");
    const allowed = new Set(["Sa", "Ma"]);
    expect(findGrammarConflicts(items, allowed)).toEqual(["Komal Ga"]);
  });

  it("ignores rests (null short) entirely", () => {
    const { items } = parseSargamPhrase("S , - S");
    const allowed = new Set(["Sa"]);
    expect(findGrammarConflicts(items, allowed)).toEqual([]);
  });

  it("falls back to the raw short code if it has no known display name", () => {
    const { items } = parseSargamPhrase("S");
    const allowed = new Set<string>();
    expect(findGrammarConflicts(items, allowed)).toEqual(["Sa"]);
  });
});
