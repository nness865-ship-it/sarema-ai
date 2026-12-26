import { describe, expect, it } from "vitest";
import { hzToNote, noteToHz, swarFromHz, swarHz, median } from "./swar";
import { TAALS, matraKind, vibhagMark, vibhagStarts, bolForMatra, taalById, layaName } from "./taal";
import { detectPitch } from "./yin";

describe("swar", () => {
  it("converts notes and Hz both ways", () => {
    expect(noteToHz("A", 4)).toBeCloseTo(440);
    expect(noteToHz("C", 3)).toBeCloseTo(130.81, 1);
    expect(hzToNote(261.63)).toMatchObject({ note: "C", octave: 4 });
    expect(hzToNote(0)).toBeNull();
  });

  it("maps a sung pitch to the nearest swar relative to Sa", () => {
    const sa = noteToHz("C#", 3);
    const pa = swarFromHz(sa * 1.5, sa);
    expect(pa.short).toBe("P");
    expect(pa.saptak).toBe("madhya");
    expect(Math.abs(pa.cents)).toBeLessThan(3); // just-intonation Pa is ~2 cents sharp of ET

    const mandraNi = swarFromHz(swarHz(sa, 11, -1), sa);
    expect(mandraNi).toMatchObject({ short: "N", saptak: "mandra", octave: -1 });

    const sharpGa = swarFromHz(swarHz(sa, 4) * Math.pow(2, 20 / 1200), sa);
    expect(sharpGa.short).toBe("G");
    expect(sharpGa.cents).toBeCloseTo(20, 5);
  });

  it("median handles odd and even lists", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
});

describe("taal", () => {
  it("every taal's vibhags add up to its matras and thekas match length", () => {
    for (const t of TAALS) {
      expect(t.vibhags.reduce((a, b) => a + b, 0)).toBe(t.matras);
      if (t.bols) expect(t.bols).toHaveLength(t.matras);
      for (const m of [...t.taali, ...t.khali]) expect(vibhagStarts(t)).toContain(m);
    }
  });

  it("marks teentaal as X 2 0 3", () => {
    const t = taalById("teentaal");
    expect(vibhagStarts(t).map((m) => vibhagMark(t, m))).toEqual(["X", "2", "0", "3"]);
    expect(matraKind(t, 9)).toBe("khali");
    expect(bolForMatra(t, 10)).toBe("tin");
  });

  it("rupak starts on khali", () => {
    const t = taalById("rupak");
    expect(vibhagStarts(t).map((m) => vibhagMark(t, m))).toEqual(["0", "1", "2"]);
  });

  it("falls back to accents when no theka is verified", () => {
    const t = taalById("ektaal");
    expect(bolForMatra(t, 1)).toBe("dha");
    expect(bolForMatra(t, 3)).toBe("tin");
  });

  it("names laya", () => {
    expect(layaName(40)).toBe("vilambit");
    expect(layaName(120)).toBe("madhya");
    expect(layaName(300)).toBe("drut");
  });
});

describe("yin", () => {
  const sr = 48000;
  const tone = (hz: number, n = 2048) => {
    const b = new Float32Array(n);
    for (let i = 0; i < n; i++) b[i] = 0.4 * Math.sin((2 * Math.PI * hz * i) / sr) + 0.15 * Math.sin((4 * Math.PI * hz * i) / sr);
    return b;
  };

  it.each([82.4, 138.6, 220, 440, 880])("finds %f Hz within 5 cents", (hz) => {
    const est = detectPitch(tone(hz), sr);
    expect(est).not.toBeNull();
    expect(Math.abs(1200 * Math.log2(est!.hz / hz))).toBeLessThan(5);
  });

  it("returns null for silence", () => {
    expect(detectPitch(new Float32Array(2048), sr)).toBeNull();
  });
});
