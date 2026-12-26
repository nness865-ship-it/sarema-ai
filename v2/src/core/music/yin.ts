/**
 * YIN pitch detection (de Cheveigné & Kawahara 2002) for live, in-app pitch.
 * Pure: takes a time-domain buffer, returns Hz + clarity, or null.
 */

export interface PitchEstimate {
  hz: number;
  /** 0..1 periodicity */
  clarity: number;
}

export const MIN_HZ = 60;
export const MAX_HZ = 1100;
const THRESHOLD = 0.15;

export function rms(buf: Float32Array): number {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

export function detectPitch(buf: Float32Array, sampleRate: number, minRms = 0.01): PitchEstimate | null {
  if (rms(buf) < minRms) return null;
  const minTau = Math.floor(sampleRate / MAX_HZ);
  const maxTau = Math.min(Math.floor(sampleRate / MIN_HZ), buf.length >> 1);
  if (maxTau <= minTau + 2) return null;

  const win = buf.length - maxTau;
  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < win; i++) {
      const d = buf[i] - buf[i + tau];
      sum += d * d;
    }
    running += sum;
    cmnd[tau] = running === 0 ? 1 : (sum * tau) / running;
  }

  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (cmnd[t] < THRESHOLD) {
      while (t + 1 <= maxTau && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;

  let better = tau;
  if (tau > 1 && tau < maxTau) {
    const s0 = cmnd[tau - 1], s1 = cmnd[tau], s2 = cmnd[tau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (denom !== 0) better = tau + (s2 - s0) / denom;
  }
  const hz = sampleRate / better;
  if (hz < MIN_HZ || hz > MAX_HZ) return null;
  return { hz, clarity: Math.max(0, Math.min(1, 1 - cmnd[tau])) };
}

/** Adaptive silence gate: follows the room's background level. */
export class NoiseFloor {
  private floor = 0.004;
  push(level: number): number {
    // fall fast, rise slowly, so speech/singing doesn't drag the floor up
    this.floor = level < this.floor ? this.floor * 0.9 + level * 0.1 : this.floor * 0.998 + level * 0.002;
    return Math.max(0.006, this.floor * 2.5);
  }
}
