/**
 * Turns raw frame-by-frame pitch estimates into what a singer should see.
 *
 * A human voice never sits on one exact frequency: it has vibrato/andolan
 * (typically ~5-6 Hz, ±30-50 cents), slides into and between notes (meend),
 * drifts a few cents over a held note, and breathes. A display that shows
 * every frame as-is flickers between swaras and marks good singing as
 * besura. This tracker:
 *
 *  1. Folds back octave glitches (a frame ~1200 cents from the last 0.3s).
 *  2. Median-filters a few frames to drop single-frame blips.
 *  3. Smooths with a ~120ms time constant — vibrato's swing is averaged to
 *     its centre (a ±40c, 5.5Hz vibrato shows as roughly ±10c) — but snaps
 *     straight to a new note when the pitch jumps, so it never lags a change.
 *  4. Holds the current swara until the voice clearly leaves it (more than
 *     SWITCH_CENTS from its centre), so a wobble near the boundary between
 *     two swaras doesn't make the label flicker.
 *  5. Marks a note as "held" only once it has stayed put for HOLD_MS, so
 *     glides and attacks aren't scored as wrong notes.
 *  6. Grades with tolerances that fit real singing: within ON_SUR_CENTS is on
 *     sur, within CLOSE_CENTS is close.
 */

import { SWARAS, type Saptak } from "./livePitch";

export const ON_SUR_CENTS = 20;
export const CLOSE_CENTS = 35;
/** Frames below this YIN clarity are breath/consonants/noise, not sung pitch. */
export const MIN_CLARITY = 0.75;
const SMOOTH_TAU_MS = 120;
/** A jump this big is a new note: snap to it instead of smoothing into it. */
const SNAP_CENTS = 80;
/** How far from the current swara's centre the voice must go to switch swara. */
export const SWITCH_CENTS = 70;
/** Pitch must stay within STEADY_CENTS for HOLD_MS to count as a held note. */
const STEADY_CENTS = 40;
export const HOLD_MS = 200;
/** Keep showing the last reading through gaps this short (consonants, breaths). */
const GAP_HOLD_MS = 150;
const OCTAVE_WINDOW_MS = 300;
const MEDIAN_FRAMES = 5;

export type SurStatus = "on" | "close" | "off";

export interface TrackedReading {
  /** 0..11 index into SWARAS. */
  index: number;
  name: string;
  saptak: Saptak;
  /** Smoothed signed cents off the swara (positive = sharp). */
  cents: number;
  /** Smoothed cents above Sa (continuous). */
  centsFromSa: number;
  /** Unsmoothed (octave-corrected, median-filtered) cents above Sa — for drawing the trace. */
  rawCentsFromSa: number;
  /** True once the note has been held steadily for HOLD_MS. */
  held: boolean;
  status: SurStatus;
}

export function statusFor(cents: number): SurStatus {
  const a = Math.abs(cents);
  return a <= ON_SUR_CENTS ? "on" : a <= CLOSE_CENTS ? "close" : "off";
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export class SingingTracker {
  private recent: { t: number; c: number }[] = []; // cents as heard (before octave folding), last OCTAVE_WINDOW_MS
  private medianBuf: number[] = [];
  private smoothed: number | null = null;
  private lastT: number | null = null;
  private swaraCentre: number | null = null; // cents from Sa of the current swara (multiple of 100)
  private steadySince: number | null = null;
  private steadyHistory: { t: number; c: number }[] = [];
  private lastVoicedT = -Infinity;
  private last: TrackedReading | null = null;

  private saHz: number;

  constructor(saHz: number) {
    this.saHz = saHz;
  }

  setSa(saHz: number): void {
    if (saHz !== this.saHz) {
      this.saHz = saHz;
      this.reset();
    }
  }

  reset(): void {
    this.recent = [];
    this.medianBuf = [];
    this.smoothed = null;
    this.lastT = null;
    this.swaraCentre = null;
    this.steadySince = null;
    this.steadyHistory = [];
    this.last = null;
  }

  /**
   * Feed one analysis frame. `hz` null (or low clarity) means no pitch this
   * frame. Returns what to display now (null = nothing being sung).
   */
  push(hz: number | null, clarity: number, tMs: number): TrackedReading | null {
    if (hz == null || !(hz > 0) || clarity < MIN_CLARITY) {
      if (tMs - this.lastVoicedT > GAP_HOLD_MS) {
        this.reset();
        return null;
      }
      return this.last; // brief gap: keep showing the note
    }
    this.lastVoicedT = tMs;
    let c = 1200 * Math.log2(hz / this.saHz);

    // 1. octave-glitch guard against the recent pitch. The history holds what
    //    was heard, not the folded values: folding against its own output let
    //    one wrong start (e.g. the tanpura's low Sa) lock every later note an
    //    octave off. Against what was heard, a real note takes over within
    //    OCTAVE_WINDOW_MS and only brief glitches get folded.
    const heard = c;
    this.recent = this.recent.filter((r) => tMs - r.t <= OCTAVE_WINDOW_MS);
    if (this.recent.length >= 4) {
      const m = median(this.recent.map((r) => r.c));
      if (Math.abs(c - m - 1200) < 150) c -= 1200;
      else if (Math.abs(c - m + 1200) < 150) c += 1200;
    }
    this.recent.push({ t: tMs, c: heard });

    // 2. short median
    this.medianBuf.push(c);
    if (this.medianBuf.length > MEDIAN_FRAMES) this.medianBuf.shift();
    const cm = median(this.medianBuf);

    // 3. smoothing, with a snap for real note changes
    if (this.smoothed == null || this.lastT == null || Math.abs(cm - this.smoothed) > SNAP_CENTS) {
      this.smoothed = cm;
      this.steadyHistory = [];
      this.steadySince = tMs;
    } else {
      const alpha = 1 - Math.exp(-(tMs - this.lastT) / SMOOTH_TAU_MS);
      this.smoothed += alpha * (cm - this.smoothed);
    }
    this.lastT = tMs;
    const s = this.smoothed;

    // 4. swara with hysteresis
    if (this.swaraCentre == null || Math.abs(s - this.swaraCentre) > SWITCH_CENTS) {
      this.swaraCentre = Math.round(s / 100) * 100;
    }
    const centre = this.swaraCentre;

    // 5. held-note detection on the smoothed pitch
    this.steadyHistory.push({ t: tMs, c: s });
    this.steadyHistory = this.steadyHistory.filter((r) => tMs - r.t <= HOLD_MS);
    const span = Math.max(...this.steadyHistory.map((r) => r.c)) - Math.min(...this.steadyHistory.map((r) => r.c));
    if (span > STEADY_CENTS) this.steadySince = tMs;
    const held = this.steadySince != null && tMs - this.steadySince >= HOLD_MS;

    const steps = Math.round(centre / 100);
    const octaveOffset = Math.floor(steps / 12);
    const index = ((steps % 12) + 12) % 12;
    const cents = s - centre;
    this.last = {
      index,
      name: SWARAS[index].name,
      saptak: octaveOffset < 0 ? "mandra" : octaveOffset > 0 ? "taar" : "madhya",
      cents,
      centsFromSa: s,
      rawCentsFromSa: cm,
      held,
      status: statusFor(cents),
    };
    return this.last;
  }
}

export interface HeldStat {
  /** Held frames on this swara. */
  frames: number;
  onSurFrames: number;
  centsSum: number;
}

export function emptyHeldStats(): HeldStat[] {
  return SWARAS.map(() => ({ frames: 0, onSurFrames: 0, centsSum: 0 }));
}

/** Adds a reading to per-swara stats — only held notes count, so glides and attacks aren't scored. */
export function addHeld(stats: HeldStat[], r: TrackedReading | null): HeldStat[] {
  if (!r || !r.held) return stats;
  const next = stats.slice();
  const s = { ...next[r.index] };
  s.frames += 1;
  s.centsSum += r.cents;
  if (r.status === "on") s.onSurFrames += 1;
  next[r.index] = s;
  return next;
}

/** How long the meter needle takes to settle (vs ~120ms for the reading itself). */
const METER_TAU_MS = 350;
/** A jump bigger than this (a new note, not a wobble) moves the needle at once. */
const METER_SNAP_CENTS = 60;

/**
 * A calmer cents value for the flat/sharp meter. The tracker's own reading
 * follows the voice closely (it scores held notes); a needle that follows it
 * that closely shivers with every wobble of the voice, which reads as noise.
 * This settles over ~1/3s and jumps straight to a new note. Null while there
 * is no reading.
 */
export class MeterSmoother {
  private value: number | null = null;
  private index: number | null = null;
  private lastT: number | null = null;

  push(r: TrackedReading | null, tMs: number): number | null {
    if (!r) {
      this.value = null;
      this.index = null;
      this.lastT = null;
      return null;
    }
    if (this.value == null || this.lastT == null || r.index !== this.index || Math.abs(r.cents - this.value) > METER_SNAP_CENTS) {
      this.value = r.cents;
    } else {
      this.value += (1 - Math.exp(-Math.max(0, tMs - this.lastT) / METER_TAU_MS)) * (r.cents - this.value);
    }
    this.index = r.index;
    this.lastT = tMs;
    return this.value;
  }
}
