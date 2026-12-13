import { describe, expect, it } from "vitest";
import { HOLD_MS, MeterSmoother, SingingTracker, addHeld, emptyHeldStats, statusFor, type TrackedReading } from "../singingTracker";

const SA = 110;
const FRAME = 1000 / 60;
const hzAt = (centsFromSa: number) => SA * Math.pow(2, centsFromSa / 1200);

/** Feeds a sung note (with optional vibrato) and returns every reading. */
function sing(tr: SingingTracker, centre: number, ms: number, opts: { vibrato?: number; t0?: number } = {}) {
  const out = [];
  const t0 = opts.t0 ?? 0;
  for (let t = 0; t < ms; t += FRAME) {
    const c = centre + (opts.vibrato ?? 0) * Math.sin(2 * Math.PI * 5.5 * (t / 1000));
    out.push(tr.push(hzAt(c), 0.95, t0 + t));
  }
  return out;
}

describe("statusFor", () => {
  it("uses singer-friendly tolerances", () => {
    expect(statusFor(0)).toBe("on");
    expect(statusFor(-18)).toBe("on");
    expect(statusFor(28)).toBe("close");
    expect(statusFor(-50)).toBe("off");
  });
});

describe("SingingTracker", () => {
  it("averages out vibrato: a ±40c vibrato on Pa reads as Pa, on sur", () => {
    const tr = new SingingTracker(SA);
    const r = sing(tr, 700, 1500, { vibrato: 40 });
    const late = r.slice(40).filter(Boolean);
    expect(late.every((x) => x!.name === "Pa")).toBe(true);
    expect(late.every((x) => Math.abs(x!.cents) < 20)).toBe(true);
  });

  it("does not flicker between swaras when wobbling near a boundary", () => {
    const tr = new SingingTracker(SA);
    // sung 45 cents flat of Ga with vibrato: crosses the Ga / komal Ga boundary every cycle
    const names = sing(tr, 355, 2000, { vibrato: 25 }).slice(20).filter(Boolean).map((x) => x!.name);
    expect(new Set(names).size).toBe(1);
  });

  it("follows a real note change immediately", () => {
    const tr = new SingingTracker(SA);
    sing(tr, 0, 600);
    const r = sing(tr, 700, 300, { t0: 600 });
    expect(r[6]!.name).toBe("Pa"); // within ~0.1s
  });

  it("folds back an octave glitch", () => {
    const tr = new SingingTracker(SA);
    sing(tr, 700, 500);
    const glitch = tr.push(hzAt(700) / 2, 0.95, 520);
    expect(glitch!.name).toBe("Pa");
    expect(glitch!.saptak).toBe("madhya");
  });

  it("doesn't get stuck an octave off after a wrong start", () => {
    // e.g. the tanpura's low Sa heard for a moment before the singer starts
    const tr = new SingingTracker(SA);
    sing(tr, -1200, 250);
    const r = sing(tr, 0, 1000, { t0: 260 });
    const late = r.slice(Math.ceil(400 / FRAME)).filter(Boolean);
    expect(late.length).toBeGreaterThan(0);
    expect(late.every((x) => x!.saptak === "madhya" && x!.name === "Sa")).toBe(true);
  });

  it("only counts a note as held once it has been steady for a while", () => {
    const tr = new SingingTracker(SA);
    const r = sing(tr, 400, 600);
    expect(r[2]!.held).toBe(false);
    expect(r[Math.ceil((HOLD_MS + 100) / FRAME)]!.held).toBe(true);
  });

  it("keeps showing the note through a short breath, clears after silence", () => {
    const tr = new SingingTracker(SA);
    sing(tr, 0, 500);
    expect(tr.push(null, 0, 560)).not.toBeNull();
    expect(tr.push(null, 0, 900)).toBeNull();
  });

  it("reads saptak from the Sa", () => {
    const tr = new SingingTracker(SA);
    const r = sing(tr, -500, 400);
    expect(r[r.length - 1]).toMatchObject({ name: "Pa", saptak: "mandra" });
  });
});

describe("addHeld", () => {
  it("scores only held notes", () => {
    const tr = new SingingTracker(SA);
    let stats = emptyHeldStats();
    for (const r of sing(tr, 0, 1000)) stats = addHeld(stats, r);
    const heldFrames = stats[0].frames;
    expect(heldFrames).toBeGreaterThan(0);
    expect(heldFrames).toBeLessThan(1000 / FRAME);
    expect(stats[0].onSurFrames).toBe(heldFrames);
  });
});

describe("MeterSmoother", () => {
  const reading = (index: number, cents: number) =>
    ({ index, name: "Sa", saptak: "madhya", cents, centsFromSa: index * 100 + cents, rawCentsFromSa: 0, held: true, status: "on" }) as TrackedReading;

  it("calms a wobbling reading", () => {
    const m = new MeterSmoother();
    const shown: number[] = [];
    for (let i = 0; i < 120; i++) shown.push(m.push(reading(0, 10 + (i % 2 ? 12 : -12)), i * 1000 / 60)!);
    const late = shown.slice(60);
    expect(Math.max(...late) - Math.min(...late)).toBeLessThan(6); // the input swings 24 cents frame to frame
    expect(Math.abs(late.reduce((a, b) => a + b, 0) / late.length - 10)).toBeLessThan(2);
  });

  it("jumps straight to a new note", () => {
    const m = new MeterSmoother();
    for (let i = 0; i < 30; i++) m.push(reading(0, -20), i * 16);
    expect(m.push(reading(2, 15), 30 * 16)).toBe(15);
  });

  it("clears when the reading goes away", () => {
    const m = new MeterSmoother();
    m.push(reading(0, 5), 0);
    expect(m.push(null, 16)).toBeNull();
  });
});
