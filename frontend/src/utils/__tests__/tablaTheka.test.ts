import { describe, expect, it } from "vitest";
import { accentGain, bolForMatra, FALLBACK_BOLS, matraKind } from "../tablaTheka";
import type { TaalDef } from "../../types/analysis";

const TEENTAAL: TaalDef = { name: "Teentaal", matras: 16, vibhags: [4, 4, 4, 4], taali: [1, 5, 13], khali: [9], bols: null };

describe("matraKind", () => {
  it("matra 1 is always sam, even if it's also listed as taali or khali", () => {
    expect(matraKind(TEENTAAL, 1)).toBe("sam");
  });

  it("identifies a khali matra", () => {
    expect(matraKind(TEENTAAL, 9)).toBe("khali");
  });

  it("identifies a taali matra that isn't matra 1", () => {
    expect(matraKind(TEENTAAL, 5)).toBe("taali");
    expect(matraKind(TEENTAAL, 13)).toBe("taali");
  });

  it("falls back to plain 'matra' for an unmarked beat", () => {
    expect(matraKind(TEENTAAL, 3)).toBe("matra");
  });

  it("khali takes priority over taali if a matra were (incorrectly) listed in both", () => {
    const overlapping: TaalDef = { ...TEENTAAL, taali: [9], khali: [9] };
    expect(matraKind(overlapping, 9)).toBe("khali");
  });
});

describe("accentGain", () => {
  it("gives sam the loudest accent, then taali, then matra, then khali quietest", () => {
    const sam = accentGain(TEENTAAL, 1);
    const taali = accentGain(TEENTAAL, 5);
    const matra = accentGain(TEENTAAL, 3);
    const khali = accentGain(TEENTAAL, 9);
    expect(sam).toBeGreaterThan(taali);
    expect(taali).toBeGreaterThan(matra);
    expect(matra).toBeGreaterThan(khali);
  });
});

describe("bolForMatra", () => {
  it("uses the generic fallback accent click when the taal has no verified theka", () => {
    expect(bolForMatra(TEENTAAL, 1)).toBe(FALLBACK_BOLS.sam);
    expect(bolForMatra(TEENTAAL, 9)).toBe(FALLBACK_BOLS.khali);
    expect(bolForMatra(TEENTAAL, 5)).toBe(FALLBACK_BOLS.taali);
    expect(bolForMatra(TEENTAAL, 3)).toBe(FALLBACK_BOLS.matra);
  });

  it("uses the taal's own verified theka bol when one is present", () => {
    const withTheka: TaalDef = { ...TEENTAAL, bols: ["dhin", "na"] };
    expect(bolForMatra(withTheka, 1)).toBe("dhin");
    expect(bolForMatra(withTheka, 2)).toBe("na");
  });

  it("falls back to the generic accent for a matra beyond the verified theka's length", () => {
    const shortTheka: TaalDef = { ...TEENTAAL, bols: ["dhin"] };
    expect(bolForMatra(shortTheka, 2)).toBe(FALLBACK_BOLS.matra);
  });
});
