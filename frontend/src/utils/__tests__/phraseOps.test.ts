import { describe, expect, it } from "vitest";
import { serializePhrase, shiftOctave, transposeNotes } from "../phraseOps";
import type { PhraseItem } from "../sargamPhrase";

function note(short: string | null, octave = 0, tiedExtra = 0, phraseGroup = 0): PhraseItem {
  return { short, octave, tiedExtra, ornament: null, phraseGroup, source: "user", confidence: 1 };
}

describe("serializePhrase", () => {
  it("renders plain shuddha notes by their letter", () => {
    expect(serializePhrase([note("Sa"), note("Re"), note("Ga")])).toBe("S R G");
  });

  it("renders komal/tivra notes with their lowercase letter", () => {
    expect(serializePhrase([note("Re_komal"), note("Ma_tivra")])).toBe("r m");
  });

  it("appends dots after the letter for a higher octave, before it for a lower octave", () => {
    expect(serializePhrase([note("Sa", 1), note("Sa", 2), note("Sa", -1)])).toBe("S. S.. .S");
  });

  it("renders a tied note's extra ticks as trailing tildes", () => {
    expect(serializePhrase([note("Sa", 0, 2)])).toBe("S ~~");
  });

  it("renders a rest right before a phrase-group boundary as a comma, otherwise a dash", () => {
    const items = [note("Sa", 0, 0, 0), note(null, 0, 0, 0), note("Re", 0, 0, 1)];
    expect(serializePhrase(items)).toBe("S , R");
  });

  it("renders a rest not followed by a group boundary as a dash", () => {
    const items = [note("Sa", 0, 0, 0), note(null, 0, 0, 0), note("Re", 0, 0, 0)];
    expect(serializePhrase(items)).toBe("S - R");
  });

  it("renders a trailing rest (no next item) as a dash", () => {
    expect(serializePhrase([note("Sa"), note(null)])).toBe("S -");
  });

  it("returns an empty string for an empty phrase", () => {
    expect(serializePhrase([])).toBe("");
  });
});

describe("transposeNotes", () => {
  it("returns the same array reference for a zero shift", () => {
    const items = [note("Sa")];
    expect(transposeNotes(items, 0)).toBe(items);
  });

  it("shifts a note up within the same octave", () => {
    const [result] = transposeNotes([note("Sa")], 2);
    expect(result.short).toBe("Re");
    expect(result.octave).toBe(0);
  });

  it("wraps into the next octave when the shift crosses Sa", () => {
    const [result] = transposeNotes([note("Ni")], 3); // Ni (semitone 11) + 3 = 14 -> semitone 2 (Re), octave +1
    expect(result.short).toBe("Re");
    expect(result.octave).toBe(1);
  });

  it("wraps into a lower octave for a negative shift crossing Sa", () => {
    const [result] = transposeNotes([note("Sa")], -1); // -1 -> Ni, octave -1
    expect(result.short).toBe("Ni");
    expect(result.octave).toBe(-1);
  });

  it("leaves rests untouched", () => {
    const [result] = transposeNotes([note(null)], 3);
    expect(result.short).toBeNull();
  });
});

describe("shiftOctave", () => {
  it("returns the same array reference for a zero delta", () => {
    const items = [note("Sa")];
    expect(shiftOctave(items, 0)).toBe(items);
  });

  it("adds the delta to every note's octave", () => {
    const result = shiftOctave([note("Sa", 0), note("Re", 1)], 1);
    expect(result.map((r) => r.octave)).toEqual([1, 2]);
  });

  it("leaves rests untouched", () => {
    const [result] = shiftOctave([note(null, 0)], 2);
    expect(result.octave).toBe(0);
  });
});
