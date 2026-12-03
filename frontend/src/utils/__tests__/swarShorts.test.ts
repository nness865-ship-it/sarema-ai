import { describe, expect, it } from "vitest";
import { SARGAM_TOKEN_MAP, SWAR_SHORT_DEFS, SWAR_SHORT_MAP } from "../swarShorts";

describe("SWAR_SHORT_DEFS", () => {
  it("has exactly twelve entries, one per semitone", () => {
    expect(SWAR_SHORT_DEFS).toHaveLength(12);
  });

  it("covers every semitone from 0 to 11 exactly once", () => {
    const semitones = SWAR_SHORT_DEFS.map((s) => s.semitone).sort((a, b) => a - b);
    expect(semitones).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("has unique short codes", () => {
    const shorts = SWAR_SHORT_DEFS.map((s) => s.short);
    expect(new Set(shorts).size).toBe(shorts.length);
  });

  it("has unique letter codes", () => {
    const letters = SWAR_SHORT_DEFS.map((s) => s.letter);
    expect(new Set(letters).size).toBe(letters.length);
  });

  it("has unique sargam codes", () => {
    const sargams = SWAR_SHORT_DEFS.map((s) => s.sargam);
    expect(new Set(sargams).size).toBe(sargams.length);
  });

  it("uses an uppercase letter for every natural (shuddha) position and lowercase for every altered one", () => {
    // Sa, Re, Ga, Ma, Pa, Dha, Ni are natural; Ma_tivra and the _komal
    // variants are the altered ("black key") positions.
    for (const s of SWAR_SHORT_DEFS) {
      const isAltered = s.short.includes("komal") || s.short.includes("tivra");
      if (isAltered) {
        expect(s.letter).toBe(s.letter.toLowerCase());
      } else {
        expect(s.letter).toBe(s.letter.toUpperCase());
      }
    }
  });
});

describe("SWAR_SHORT_MAP", () => {
  it("resolves every def by its short code", () => {
    for (const s of SWAR_SHORT_DEFS) {
      expect(SWAR_SHORT_MAP[s.short]).toBe(s);
    }
  });

  it("has no extra entries beyond the defs list", () => {
    expect(Object.keys(SWAR_SHORT_MAP)).toHaveLength(SWAR_SHORT_DEFS.length);
  });

  it("returns undefined for an unknown short code", () => {
    expect(SWAR_SHORT_MAP["NotAReal"]).toBeUndefined();
  });
});

describe("SARGAM_TOKEN_MAP", () => {
  it("resolves a swar by its single-letter form", () => {
    expect(SARGAM_TOKEN_MAP["G"].short).toBe("Ga");
  });

  it("resolves a swar by its full sargam word", () => {
    expect(SARGAM_TOKEN_MAP["Ga"].short).toBe("Ga");
  });

  it("treats the lowercase letter and lowercase sargam word as the same komal/tivra swar", () => {
    expect(SARGAM_TOKEN_MAP["g"].short).toBe("Ga_komal");
    expect(SARGAM_TOKEN_MAP["ga"].short).toBe("Ga_komal");
  });

  it("has two entries (letter + sargam) for every def", () => {
    expect(Object.keys(SARGAM_TOKEN_MAP)).toHaveLength(SWAR_SHORT_DEFS.length * 2);
  });

  it("returns undefined for an unrecognized token", () => {
    expect(SARGAM_TOKEN_MAP["Zz"]).toBeUndefined();
  });
});
