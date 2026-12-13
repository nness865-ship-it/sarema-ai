import { describe, expect, it } from "vitest";
import { addToStats, detectPitch, emptyStats, median, swaraFromHz } from "../livePitch";

const SR = 48000;

function tone(hz: number, harmonics = [1, 0.5, 0.3], n = 2048, amp = 0.3): Float32Array {
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = 0;
    harmonics.forEach((a, h) => {
      v += a * Math.sin((2 * Math.PI * hz * (h + 1) * i) / SR);
    });
    buf[i] = amp * v;
  }
  return buf;
}

describe("detectPitch", () => {
  it.each([82.4, 110, 130.81, 220, 261.63, 440, 880])("finds %f Hz within 5 cents", (hz: number) => {
    const est = detectPitch(tone(hz), SR);
    expect(est).not.toBeNull();
    expect(Math.abs(1200 * Math.log2(est!.hz / hz))).toBeLessThan(5);
  });

  it("returns null for silence", () => {
    expect(detectPitch(new Float32Array(2048), SR)).toBeNull();
  });

  it("returns null for noise", () => {
    const buf = new Float32Array(2048);
    let seed = 1;
    for (let i = 0; i < buf.length; i++) {
      seed = (seed * 16807) % 2147483647;
      buf[i] = (seed / 2147483647 - 0.5) * 0.6;
    }
    expect(detectPitch(buf, SR)).toBeNull();
  });
});

describe("swaraFromHz", () => {
  const sa = 130.81; // C3

  it("names shuddh, komal and tivra swaras", () => {
    expect(swaraFromHz(196.0, sa).name).toBe("Pa"); // G3
    expect(swaraFromHz(155.56, sa).name).toBe("komal Ga"); // D#3
    expect(swaraFromHz(185.0, sa).name).toBe("tivra Ma"); // F#3
  });

  it("assigns saptak", () => {
    expect(swaraFromHz(98.0, sa)).toMatchObject({ name: "Pa", saptak: "mandra" }); // G2
    expect(swaraFromHz(130.81, sa)).toMatchObject({ name: "Sa", saptak: "madhya" });
    expect(swaraFromHz(261.63, sa)).toMatchObject({ name: "Sa", saptak: "taar" });
  });

  it("reports signed cents off the swara", () => {
    const sharp = swaraFromHz(sa * Math.pow(2, 20 / 1200), sa);
    expect(sharp.name).toBe("Sa");
    expect(sharp.cents).toBeCloseTo(20, 1);
    const flatPa = swaraFromHz(196.0 * Math.pow(2, -30 / 1200), sa);
    expect(flatPa.name).toBe("Pa");
    expect(flatPa.cents).toBeCloseTo(-30, 0);
  });
});

describe("stats", () => {
  it("counts on-sur frames and average lean per swara", () => {
    let s = emptyStats();
    s = addToStats(s, swaraFromHz(130.81, 130.81));
    s = addToStats(s, swaraFromHz(130.81 * Math.pow(2, 40 / 1200), 130.81));
    expect(s[0].frames).toBe(2);
    expect(s[0].onSurFrames).toBe(1);
    expect(s[0].centsSum / s[0].frames).toBeCloseTo(20, 0);
  });

  it("median ignores a single glitch", () => {
    expect(median([220, 440, 221])).toBe(221);
  });
});
