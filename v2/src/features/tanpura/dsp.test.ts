import { describe, expect, it } from "vitest";
import { crossfadeLoop, pickRecording } from "./dsp";

describe("tanpura sample choice", () => {
  it("uses the exact recording when one exists", () => {
    expect(pickRecording("C", 3, "Pa")).toMatchObject({ file: "tanpura_keys/c.mp3", shift: 0, rate: 1 });
    expect(pickRecording("A", 2, "Pa")).toMatchObject({ file: "tanpura_keys/a.mp3", shift: 0 });
  });

  it("shifts the nearest recording, not the same letter an octave away", () => {
    const r = pickRecording("A", 3, "Pa"); // A3 is 3 semitones above F3
    expect(r.file).toBe("tanpura_keys/f.mp3");
    expect(r.shift).toBe(4);
  });

  it("skips the missing Sa–Ma F file", () => {
    expect(pickRecording("F", 3, "Ma").file).not.toContain("/f.mp3");
  });

  it("folds fine cents into the playback rate", () => {
    expect(pickRecording("C", 3, "Pa", 50).rate).toBeCloseTo(Math.pow(2, 0.5 / 12));
  });
});

describe("seamless loop", () => {
  it("wraps continuously into what followed the loop point", () => {
    const data = Float32Array.from({ length: 100 }, (_, i) => i);
    const out = crossfadeLoop(data, 80, 10);
    expect(out).toHaveLength(80);
    // first sample is almost entirely the post-loop audio (80)
    expect(out[0]).toBeGreaterThan(70);
    // after the crossfade it's the original again
    expect(out[20]).toBe(20);
  });
});
