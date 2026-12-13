import { describe, expect, it } from "vitest";
import {
  CLARITY_BAND_COUNT,
  SECOND_STRING_BALANCE,
  clarityMakeupDb,
  crossfadeLoop,
  droneToneGain,
  droneTones,
  wavePeak,
  sampledRms,
  saPaClarityBands,
  seamlessLoopLength,
} from "../tanpuraDsp";

const SR = 8000;

/** A decaying pluck every 0.65s, like a tanpura cycle. */
function plucks(seconds: number): Float32Array {
  const n = seconds * SR;
  const out = new Float32Array(n);
  for (let start = 0; start < n; start += Math.round(0.65 * SR)) {
    for (let i = start; i < n; i++) {
      const t = (i - start) / SR;
      out[i] += Math.sin(2 * Math.PI * 131 * t) * Math.exp(-t / 2.5) * 0.3;
    }
  }
  return out;
}

function rms(a: Float32Array, from: number, to: number): number {
  let s = 0;
  for (let i = from; i < to; i++) s += a[i] * a[i];
  return Math.sqrt(s / (to - from));
}

/** Plays the loop three times over, the way AudioBufferSourceNode.loop does. */
function playLooped(loop: Float32Array, times = 3): Float32Array {
  const out = new Float32Array(loop.length * times);
  for (let k = 0; k < times; k++) out.set(loop, k * loop.length);
  return out;
}

describe("crossfadeLoop", () => {
  const src = plucks(12);
  const loopLen = 5 * SR;
  const loop = crossfadeLoop(src, loopLen, Math.round(1.5 * SR));
  const played = playLooped(loop);

  it("keeps the requested loop length", () => {
    expect(loop.length).toBe(loopLen);
  });

  it("never dips in level at the loop point", () => {
    const typical = rms(played, SR, 4 * SR);
    const win = Math.round(0.02 * SR);
    for (let at = loopLen - 5 * win; at < loopLen + 10 * win; at += win) {
      expect(rms(played, at, at + win)).toBeGreaterThan(0.5 * typical);
    }
  });

  it("wraps continuously: the sample after the seam is what followed in the recording", () => {
    expect(played[loopLen]).toBeCloseTo(src[loopLen], 2);
    const jump = Math.abs(played[loopLen] - played[loopLen - 1]);
    const normalStep = Math.abs(src[loopLen] - src[loopLen - 1]);
    expect(jump).toBeLessThan(normalStep * 3 + 1e-3);
  });

  it("leaves everything after the crossfade untouched", () => {
    const x = Math.round(1.5 * SR);
    for (let i = x; i < loopLen; i += 997) expect(loop[i]).toBe(src[i]);
  });

  it("shortens the loop when the recording has no audio after the loop point", () => {
    expect(seamlessLoopLength(30 * SR, 30 * SR, 1.5 * SR)).toBe(28.5 * SR);
    expect(seamlessLoopLength(30 * SR, 12 * SR, 1.5 * SR)).toBe(12 * SR);
  });
});

describe("saPaClarityBands", () => {
  it("is flat when clarity is off", () => {
    for (const b of saPaClarityBands(130.81, "Pa", 0)) expect(b.gainDb).toBe(0);
  });

  it("always returns the same number of bands so filters can be updated in place", () => {
    expect(saPaClarityBands(110, "Pa", 0.3)).toHaveLength(CLARITY_BAND_COUNT);
    expect(saPaClarityBands(110, "Ma", 1)).toHaveLength(CLARITY_BAND_COUNT);
  });

  it("lifts Sa and Pa at the right pitches for the chosen key", () => {
    const bands = saPaClarityBands(110, "Pa", 1); // Sa = A2
    const gainAt = (hz: number) => bands.find((b) => Math.abs(b.frequency - hz) < 0.01)?.gainDb ?? 0;
    expect(gainAt(110)).toBeGreaterThan(0); // Sa
    expect(gainAt(55)).toBeGreaterThan(0); // kharaj Sa
    expect(gainAt(82.5)).toBeGreaterThan(0); // mandra Pa (E2)
    expect(gainAt(165)).toBeGreaterThan(0); // Pa (E3)
    expect(gainAt(275)).toBeLessThan(0); // jawari overtone (taar Ga)
  });

  it("follows Ma instead of Pa for a Sa-Ma tanpura", () => {
    const freqs = saPaClarityBands(130.81, "Ma", 1).map((b) => b.frequency);
    expect(freqs.some((f) => Math.abs(f - (130.81 * 2) / 3) < 0.01)).toBe(true); // mandra Ma
    expect(freqs.some((f) => Math.abs(f - 130.81 * 0.75) < 0.01)).toBe(false);
  });
});

describe("clarityMakeupDb", () => {
  it("is 0 when clarity is off and matches the measured loudness rise", () => {
    expect(clarityMakeupDb(0)).toBe(0);
    const measured: [number, number][] = [[0.2, 0.3], [0.4, 1.8], [0.6, 4.4], [0.8, 8.2], [1, 13.1]];
    for (const [a, rise] of measured) expect(Math.abs(clarityMakeupDb(a) + rise)).toBeLessThan(0.5);
  });

  it("goes to full strength at 100%", () => {
    const sa = saPaClarityBands(130.81, "Pa", 1).find((b) => Math.abs(b.frequency - 130.81) < 0.01)!;
    expect(sa.gainDb).toBeCloseTo(18, 5);
  });
});

describe("droneTones", () => {
  it("puts steady tones only on Sa and the Pa you sing (same octave)", () => {
    const freqs = droneTones(130.81, "Pa").map((t) => t.frequency);
    expect(freqs).toHaveLength(2);
    expect(freqs[0]).toBeCloseTo(130.81, 5); // Sa C3
    expect(freqs[1]).toBeCloseTo(196.215, 3); // Pa G3
  });

  it("uses madhya Ma for a Sa-Ma tanpura", () => {
    expect(droneTones(130.81, "Ma")[1].frequency).toBeCloseTo((130.81 * 4) / 3, 5);
  });

  it("sets the Pa/Ma tone to the level it's given", () => {
    expect(droneTones(146.83, "Pa", 1.3)[1].weight).toBe(1.3);
    expect(droneTones(146.83, "Pa")[0].weight).toBe(1);
  });

  it("has a calibrated Sa/Pa balance for every Sa-Pa recording and every Sa-Ma one", () => {
    const keys = ["c", "db", "d", "eb", "e", "f", "gb", "g", "ab", "a", "bb", "b"];
    for (const k of keys) expect(SECOND_STRING_BALANCE.Pa[k]).toBeGreaterThan(0);
    for (const k of keys.filter((k) => k !== "f")) expect(SECOND_STRING_BALANCE.Ma[k]).toBeGreaterThan(0);
    for (const w of [...Object.values(SECOND_STRING_BALANCE.Pa), ...Object.values(SECOND_STRING_BALANCE.Ma)]) {
      expect(w).toBeGreaterThan(0.5);
      expect(w).toBeLessThan(2);
    }
  });

  it("is silent at 0 and scales with the tanpura's level", () => {
    expect(droneToneGain(0, 0.2)).toBe(0);
    expect(droneToneGain(1, 0.2)).toBeCloseTo(2 * droneToneGain(1, 0.1), 10);
  });

  it("measures RMS", () => {
    const sq = new Float32Array(1600).map((_, i) => (i % 2 ? 0.5 : -0.5));
    expect(sampledRms(sq, 1)).toBeCloseTo(0.5, 10);
  });
});

describe("wavePeak", () => {
  it("is 1 for a pure sine", () => {
    expect(wavePeak([1])).toBeCloseTo(1, 3);
  });
});
