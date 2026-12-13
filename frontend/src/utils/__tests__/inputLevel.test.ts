import { describe, expect, it } from "vitest";
import { MIN_GATE, NoiseFloor } from "../inputLevel";

describe("NoiseFloor", () => {
  it("lets soft notes through in a quiet room", () => {
    const nf = new NoiseFloor();
    let gate = 0;
    for (let i = 0; i < 120; i++) gate = nf.push(0.0008); // laptop-mic hiss, nobody singing
    for (let i = 0; i < 240; i++) gate = nf.push(i % 4 ? 0.004 : 0.0008); // soft singing, with breaths
    expect(gate).toBeLessThan(0.004); // a soft mandra note (~0.004) still counts
    expect(gate).toBeGreaterThan(0.0008); // the hiss itself doesn't
  });

  it("follows a noisier room up", () => {
    const nf = new NoiseFloor();
    let gate = 0;
    for (let i = 0; i < 300; i++) gate = nf.push(0.01);
    expect(gate).toBeGreaterThan(0.01);
  });

  it("never drops below a minimum, even in digital silence", () => {
    const nf = new NoiseFloor();
    let gate = 0;
    for (let i = 0; i < 300; i++) gate = nf.push(0);
    expect(gate).toBe(MIN_GATE);
  });
});
