import { describe, expect, it } from "vitest";
import { hzToNoteName, hzToNoteOctave, noteNameToHz, octaveNumber } from "../pitch";

describe("pitch conversions", () => {
  it("converts A4 to exactly 440Hz", () => {
    expect(noteNameToHz("A", 4)).toBeCloseTo(440, 5);
  });

  it("converts C3 to its known frequency", () => {
    expect(noteNameToHz("C", 3)).toBeCloseTo(130.81, 1);
  });

  it("returns 0 for an unrecognized note name", () => {
    expect(noteNameToHz("H", 4)).toBe(0);
  });

  it("round-trips Hz -> note name -> Hz for a clean pitch", () => {
    const hz = noteNameToHz("G", 3);
    expect(hzToNoteName(hz)).toBe("G3");
  });

  it("splits a note name and octave separately", () => {
    expect(hzToNoteOctave(440)).toEqual({ note: "A", octave: 4 });
  });

  it("returns a dash placeholder for non-finite or non-positive frequencies", () => {
    expect(hzToNoteName(0)).toBe("—");
    expect(hzToNoteName(-5)).toBe("—");
    expect(hzToNoteName(NaN)).toBe("—");
    expect(hzToNoteName(Infinity)).toBe("—");
  });

  it("numbers octaves so relative 0 (madhya) is absolute 3, matching performer convention", () => {
    expect(octaveNumber(0)).toBe(3);
    expect(octaveNumber(1)).toBe(4); // taar
    expect(octaveNumber(-1)).toBe(2); // mandra
  });
});
