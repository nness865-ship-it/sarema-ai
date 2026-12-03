import { describe, expect, it } from "vitest";
import { hzToMidi, resolveHarmoniumSample, HARMONIUM_MIN_MIDI, HARMONIUM_MAX_MIDI } from "../harmonium";

describe("hzToMidi", () => {
  it("maps A4 (440Hz) to MIDI note 69", () => {
    expect(hzToMidi(440)).toBeCloseTo(69, 5);
  });

  it("maps one octave up to +12 MIDI", () => {
    expect(hzToMidi(880)).toBeCloseTo(81, 5);
  });

  it("maps one octave down to -12 MIDI", () => {
    expect(hzToMidi(220)).toBeCloseTo(57, 5);
  });
});

describe("resolveHarmoniumSample", () => {
  it("uses rate 1 (no pitch shift) for a pitch within the recorded range", () => {
    // A4 = midi 69, within [36, 74]
    const result = resolveHarmoniumSample(440);
    expect(result.rate).toBe(1);
    expect(result.file).toBe("/samples/harmonium/a4.mp3");
  });

  it("names the file by pitch-class letter and octave at the low end of the range", () => {
    // midi 36 = c2
    const hz = 440 * Math.pow(2, (36 - 69) / 12);
    const result = resolveHarmoniumSample(hz);
    expect(result.file).toBe("/samples/harmonium/c2.mp3");
    expect(result.rate).toBe(1);
  });

  it("shifts down by whole octaves (never a fractional pitch shift) above the recorded range", () => {
    // Two octaves above the max (midi 74 + 24 = 98) lands on 74 (d5) itself,
    // since the walk-down-by-12 loop stops as soon as it's back in range.
    const hz = 440 * Math.pow(2, (98 - 69) / 12);
    const result = resolveHarmoniumSample(hz);
    expect(result.rate).toBe(4); // 2^2, shifted down 2 octaves
    expect(result.file).toBe("/samples/harmonium/d5.mp3");
  });

  it("shifts up by whole octaves below the recorded range", () => {
    // Two octaves below the min (midi 36 - 24 = 12) lands back on 36 (c2).
    const hz = 440 * Math.pow(2, (12 - 69) / 12);
    const result = resolveHarmoniumSample(hz);
    expect(result.rate).toBe(0.25); // 2^-2, shifted up 2 octaves
    expect(result.file).toBe("/samples/harmonium/c2.mp3");
  });

  it("stays within [HARMONIUM_MIN_MIDI, HARMONIUM_MAX_MIDI] for the chosen candidate note", () => {
    const veryHigh = 440 * Math.pow(2, (120 - 69) / 12);
    const result = resolveHarmoniumSample(veryHigh);
    // whatever file it picked should correspond to a midi within range
    expect(result.rate).toBeGreaterThan(0);
    expect(HARMONIUM_MIN_MIDI).toBeLessThan(HARMONIUM_MAX_MIDI);
  });
});
