import { beforeEach, describe, expect, it, vi } from "vitest";

const { playSampleMock } = vi.hoisted(() => ({ playSampleMock: vi.fn() }));
vi.mock("../sampleBank", () => ({ playSample: playSampleMock }));

import {
  BOL_LABELS,
  BOL_NAMES,
  BOL_STROKES,
  REAL_BOL_FILES,
  isCompositeBol,
  isRealBol,
  playBol,
  realBolsFor,
  type RealBolName,
} from "../tablaBols";

const REAL_BOL_NAMES = Object.keys(REAL_BOL_FILES) as RealBolName[];

describe("tablaBols content integrity", () => {
  it("has a BOL_LABELS entry for every bol name", () => {
    for (const bol of BOL_NAMES) {
      expect(BOL_LABELS[bol]).toBeTruthy();
    }
  });

  it("has a BOL_STROKES entry for every bol name", () => {
    for (const bol of BOL_NAMES) {
      expect(BOL_STROKES[bol]).toBeDefined();
      expect(BOL_STROKES[bol].length).toBeGreaterThan(0);
    }
  });

  it("has no duplicate bol names", () => {
    expect(new Set(BOL_NAMES).size).toBe(BOL_NAMES.length);
  });

  it("every stroke's real stroke name has a real sample file", () => {
    for (const bol of BOL_NAMES) {
      for (const stroke of BOL_STROKES[bol]) {
        expect(REAL_BOL_FILES[stroke.real]).toBeTruthy();
      }
    }
  });

  it("every real bol name is itself a listed bol name", () => {
    for (const real of REAL_BOL_NAMES) {
      expect(BOL_NAMES).toContain(real);
    }
  });

  it("every label's capitalization matches its bol name", () => {
    for (const bol of BOL_NAMES) {
      expect(BOL_LABELS[bol].toLowerCase()).toBe(bol);
    }
  });
});

describe("isRealBol", () => {
  it("is true for every one of the twelve real recordings", () => {
    for (const real of REAL_BOL_NAMES) {
      expect(isRealBol(real)).toBe(true);
    }
  });

  it("is false for an alias of a real bol", () => {
    expect(isRealBol("din")).toBe(false); // alias of "dhin"
  });

  it("is false for a composite bol", () => {
    expect(isRealBol("tak")).toBe(false); // ta + ke
  });
});

describe("isCompositeBol", () => {
  it("is false for a real bol", () => {
    expect(isCompositeBol("dha")).toBe(false);
  });

  it("is false for a single-stroke alias", () => {
    expect(isCompositeBol("din")).toBe(false);
  });

  it("is true for a multi-stroke composite bol", () => {
    expect(isCompositeBol("tirakita")).toBe(true); // ti + ke + ke + ta
  });
});

describe("realBolsFor", () => {
  it("returns the single real stroke for a real bol", () => {
    expect(realBolsFor("dha")).toEqual(["dha"]);
  });

  it("returns the aliased real stroke for an alias", () => {
    expect(realBolsFor("din")).toEqual(["dhin"]);
  });

  it("returns every distinct real stroke for a composite bol", () => {
    expect(realBolsFor("tak")).toEqual(["ta", "ke"]);
  });

  it("de-duplicates a real stroke repeated within one composite bol", () => {
    // "tete" is ti+ti - the same real stroke played twice
    expect(realBolsFor("tete")).toEqual(["ti"]);
  });
});

describe("playBol", () => {
  beforeEach(() => {
    playSampleMock.mockClear();
  });

  it("plays a real bol's single buffer at the given start time", () => {
    const ctx = {} as AudioContext;
    const destination = {} as AudioNode;
    const buffer = {} as AudioBuffer;
    playBol(ctx, destination, { dha: buffer }, "dha", 1.0);
    expect(playSampleMock).toHaveBeenCalledTimes(1);
    expect(playSampleMock).toHaveBeenCalledWith(ctx, destination, buffer, 1.0, 1, 1);
  });

  it("schedules every stroke of a composite bol with its own offset", () => {
    const ctx = {} as AudioContext;
    const destination = {} as AudioNode;
    const taBuffer = {} as AudioBuffer;
    const keBuffer = {} as AudioBuffer;
    playBol(ctx, destination, { ta: taBuffer, ke: keBuffer }, "kath", 2.0);
    expect(playSampleMock).toHaveBeenCalledTimes(2);
    expect(playSampleMock).toHaveBeenNthCalledWith(1, ctx, destination, keBuffer, 2.0, 1, 1);
    expect(playSampleMock).toHaveBeenNthCalledWith(2, ctx, destination, taBuffer, 2.05, 1, 1);
  });

  it("scales stroke offsets by the playback rate", () => {
    const ctx = {} as AudioContext;
    const destination = {} as AudioNode;
    const keBuffer = {} as AudioBuffer;
    const taBuffer = {} as AudioBuffer;
    playBol(ctx, destination, { ta: taBuffer, ke: keBuffer }, "kath", 0, 2);
    // the 0.05s offset is halved at 2x playback rate
    expect(playSampleMock).toHaveBeenNthCalledWith(2, ctx, destination, taBuffer, 0.025, 2, 1);
  });

  it("skips a stroke whose real buffer hasn't been loaded", () => {
    const ctx = {} as AudioContext;
    const destination = {} as AudioNode;
    const keBuffer = {} as AudioBuffer;
    // "ta" buffer deliberately missing
    playBol(ctx, destination, { ke: keBuffer }, "kath", 0);
    expect(playSampleMock).toHaveBeenCalledTimes(1);
  });

  it("applies the given overall gain", () => {
    const ctx = {} as AudioContext;
    const destination = {} as AudioNode;
    const buffer = {} as AudioBuffer;
    playBol(ctx, destination, { dha: buffer }, "dha", 0, 1, 0.5);
    expect(playSampleMock).toHaveBeenCalledWith(ctx, destination, buffer, 0, 1, 0.5);
  });
});
