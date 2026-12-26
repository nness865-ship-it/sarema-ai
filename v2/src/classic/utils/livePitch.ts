/**
 * In-browser, real-time pitch tracking for live sur feedback.
 *
 * The Tuner sends 600ms clips to the backend's pYIN, which is accurate but
 * far too laggy to sing against. This runs YIN directly on the mic's
 * AnalyserNode buffer every animation frame, so the reading follows the
 * voice with ~50ms latency. Pure functions only — no Web Audio here — so it
 * can be unit tested with synthetic signals.
 */

export interface PitchEstimate {
  hz: number;
  /** 0..1, how periodic the frame is (1 - YIN's aperiodicity). */
  clarity: number;
}

/** Singing range we care about: low male mandra Pa (~65Hz) to high female taar Sa (~1100Hz). */
export const MIN_HZ = 65;
export const MAX_HZ = 1100;
/**
 * Default loudness below which a frame is silence. The live mic tools don't
 * use this fixed value: they pass a cut-off that follows the room's own
 * background level (utils/inputLevel), so soft low notes still count.
 */
export const SILENCE_RMS = 0.01;
/** YIN's aperiodicity threshold; lower = stricter about calling something pitched. */
const YIN_THRESHOLD = 0.15;

export function rms(buf: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

/**
 * YIN pitch detection (de Cheveigné & Kawahara, 2002): cumulative mean
 * normalised difference, absolute threshold, parabolic interpolation.
 * Returns null for silence or unpitched frames.
 */
export function detectPitch(buf: Float32Array, sampleRate: number, minRms = SILENCE_RMS): PitchEstimate | null {
  if (rms(buf) < minRms) return null;

  const minTau = Math.floor(sampleRate / MAX_HZ);
  const maxTau = Math.min(Math.floor(sampleRate / MIN_HZ), Math.floor(buf.length / 2));
  if (maxTau <= minTau + 2) return null;

  const window = buf.length - maxTau;
  const d = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < window; i++) {
      const diff = buf[i] - buf[i + tau];
      sum += diff * diff;
    }
    d[tau] = sum;
  }

  // Cumulative mean normalised difference.
  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    running += d[tau];
    cmnd[tau] = running === 0 ? 1 : (d[tau] * tau) / running;
  }

  // First dip under the threshold, then walk to its local minimum.
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (cmnd[t] < YIN_THRESHOLD) {
      while (t + 1 <= maxTau && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;

  // Parabolic interpolation for sub-sample accuracy.
  let betterTau = tau;
  if (tau > 1 && tau < maxTau) {
    const s0 = cmnd[tau - 1];
    const s1 = cmnd[tau];
    const s2 = cmnd[tau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (denom !== 0) betterTau = tau + (s2 - s0) / denom;
  }

  const hz = sampleRate / betterTau;
  if (hz < MIN_HZ || hz > MAX_HZ) return null;
  return { hz, clarity: Math.max(0, Math.min(1, 1 - cmnd[tau])) };
}

/** The 12 swaras by semitone above Sa, in Hindustani naming. */
export const SWARAS = [
  { short: "S", name: "Sa" },
  { short: "r", name: "komal Re" },
  { short: "R", name: "Re" },
  { short: "g", name: "komal Ga" },
  { short: "G", name: "Ga" },
  { short: "m", name: "Ma" },
  { short: "M", name: "tivra Ma" },
  { short: "P", name: "Pa" },
  { short: "d", name: "komal Dha" },
  { short: "D", name: "Dha" },
  { short: "n", name: "komal Ni" },
  { short: "N", name: "Ni" },
] as const;

export type Saptak = "mandra" | "madhya" | "taar";

export interface SwaraReading {
  /** 0..11, index into SWARAS. */
  index: number;
  name: string;
  saptak: Saptak;
  /** Signed cents off the nearest swara (-50..+50). Positive = sharp (besura upward). */
  cents: number;
  /** Signed cents above Sa (continuous, e.g. 700 = Pa, -500 = mandra Pa). */
  centsFromSa: number;
}

/** Maps a sung frequency to the nearest swara relative to Sa. */
export function swaraFromHz(hz: number, saHz: number): SwaraReading {
  const centsFromSa = 1200 * Math.log2(hz / saHz);
  const nearest = Math.round(centsFromSa / 100);
  const index = ((nearest % 12) + 12) % 12;
  const octaveOffset = Math.floor(nearest / 12);
  const saptak: Saptak = octaveOffset < 0 ? "mandra" : octaveOffset > 0 ? "taar" : "madhya";
  return {
    index,
    name: SWARAS[index].name,
    saptak,
    cents: centsFromSa - nearest * 100,
    centsFromSa,
  };
}

/** Within this many cents of a swara counts as "on sur". */
export const ON_SUR_CENTS = 15;

/** Median of the last few readings — removes single-frame octave/glitch jumps without much lag. */
export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export interface SwaraStat {
  frames: number;
  onSurFrames: number;
  /** Sum of signed cents, for the average lean (flat or sharp). */
  centsSum: number;
}

export function emptyStats(): SwaraStat[] {
  return SWARAS.map(() => ({ frames: 0, onSurFrames: 0, centsSum: 0 }));
}

/** Adds one reading to per-swara stats (saptaks folded together). Returns a new array. */
export function addToStats(stats: SwaraStat[], r: SwaraReading): SwaraStat[] {
  const next = stats.map((s) => ({ ...s }));
  const s = next[r.index];
  s.frames += 1;
  s.centsSum += r.cents;
  if (Math.abs(r.cents) <= ON_SUR_CENTS) s.onSurFrames += 1;
  return next;
}
