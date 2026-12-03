import { describe, expect, it } from "vitest";
import { semitoneRatio } from "../sampleBank";

describe("semitoneRatio", () => {
  it("returns 1 for no shift", () => {
    expect(semitoneRatio(0)).toBe(1);
  });

  it("doubles the rate for a full octave up", () => {
    expect(semitoneRatio(12)).toBeCloseTo(2, 10);
  });

  it("halves the rate for a full octave down", () => {
    expect(semitoneRatio(-12)).toBeCloseTo(0.5, 10);
  });

  it("matches the equal-tempered semitone ratio for a single step", () => {
    expect(semitoneRatio(1)).toBeCloseTo(Math.pow(2, 1 / 12), 10);
  });
});
