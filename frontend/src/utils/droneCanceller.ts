/**
 * Hears the singer through the app's own tanpura.
 *
 * Through speakers the microphone hears the tanpura as well as the voice, and
 * a plain pitch detector then mostly hears the tanpura (its Sa). But the app
 * knows exactly what the tanpura is playing (`ref`, tapped inside the app), so:
 *  0. Measure how late the tanpura reaches the mic (~20ms laptop speakers,
 *     up to 250ms Bluetooth) and line its output up with the mic.
 *  1. Learn how strongly each frequency of the tanpura reaches the mic, from
 *     long averages over moments when only the tanpura is heard.
 *  2. Each frame, subtract that much tanpura from the mic's power spectrum and
 *     find the pitch in what's left (autocorrelation = inverse FFT of power).
 *     The voice survives even on Sa and Pa: only the tanpura's share goes.
 *  3. Report a pitch only if a clear one is left after taking the tanpura out.
 * All timing is in milliseconds (screens run this at 60 or 120 frames/s).
 *
 * Measured on a real tanpura recording through a laptop-speaker/room model
 * (C3 and A2 keys; delays 20-220ms; tanpura 6dB under to 6dB over the voice):
 * the tanpura's Sa wrongly shown as sung 10% → 1% (57% at the worst); notes
 * in silence 19% → 3%; long phrases with only short breaths: voice shown 54%
 * → 90%, dropouts over 0.3s 142 → 51. On a real recording (MacBook speakers
 * and mic, A2): within 50 cents of the sung pitch 84% of the time.
 */

import { MAX_HZ, MIN_HZ, SILENCE_RMS, detectPitch, rms, type PitchEstimate } from "./livePitch";

const FRAME = 2048;
const NFFT = 4096; // zero-padded: the autocorrelation doesn't wrap around
const YIN_THRESHOLD = 0.15;
const CLEANED_CLEAR = 0.6; // clarity needed from the tanpura-removed signal
/**
 * "Tanpura alone" is recognised by how loud the mic is *relative to the
 * tanpura's own output* (so volume changes don't matter), compared with the
 * quietest that ratio has been over the last 20 seconds. One breath in 20s
 * keeps this right: a long phrase never becomes the "quiet" reference (it did
 * when this was the quietest 10% of the last 5s of mic loudness, so long
 * phrases were learned as tanpura and the voice dropped out for seconds).
 */
const FLOOR_MEMORY_MS = 20_000;
const FLOOR_BUCKET_MS = 1000;
const RATIO_SMOOTH_MS = 120;
/**
 * A frame teaches "tanpura alone" when that ratio is near its floor, or when
 * the mic is near what the tanpura model already predicts. The ratio test never
 * depends on the model, so a wrongly learned model can't lock itself in (that
 * lock-in is how the tanpura's Sa got shown as sung); the model test adds the
 * tanpura's plucks, which sit well above the floor.
 */
const QUIET_ABOVE_FLOOR = 1.5;
const MODEL_QUIET = 1.15;
// After the tanpura starts, always learn for this long (singers rarely start
// that fast). Longer than the slowest speaker delay (Bluetooth ~250ms): before
// the tanpura reaches the mic, the mic is near-silent, and taking that as
// "tanpura alone" broke everything for the next 20s.
const LEARN_MS = 400;
const LEARN_TAU_MS = 1000; // the tanpura model is a ~1s average of tanpura-alone moments
/**
 * Someone is singing when what's left after taking the tanpura out is at
 * least this share of the tanpura itself (then its pitch must also be clear).
 * Judging the mic's *total* loudness instead (it had to be 1.4x the tanpura)
 * lost soft low notes under a loud tanpura for seconds at a time.
 */
const VOICE_PRESENT = 0.1;
// When the tanpura is under this share of what the mic hears (headphones, or
// a quiet tanpura), there's nothing to remove: use the plain detector.
const NEGLIGIBLE_BLEED = 0.1;
// Only frequencies where the tanpura actually has sound (above this share of
// its loudest bin) are learned and predicted; elsewhere the ratio is noise.
const REF_FLOOR = 1e-4;
const REF_SMOOTH = 0.7; // room echo: smooth the (delay-aligned) tanpura spectrum a little
const OVER_SUBTRACT = 2; // plucks and echo vary around the average: take away generously
const FLOOR = 0.03;

/** In-place radix-2 complex FFT (n a power of two). `inverse` scales by 1/n. */
export function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) (re[i] /= n), (im[i] /= n);
}

const HANN = (() => {
  const w = new Float64Array(FRAME);
  for (let i = 0; i < FRAME; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1));
  return w;
})();

/** Power spectrum (bins 0..NFFT/2) of a Hann-windowed frame. */
export function powerSpectrum(frame: Float32Array): Float64Array {
  const re = new Float64Array(NFFT);
  const im = new Float64Array(NFFT);
  for (let i = 0; i < Math.min(FRAME, frame.length); i++) re[i] = frame[i] * HANN[i];
  fft(re, im);
  const p = new Float64Array(NFFT / 2 + 1);
  for (let k = 0; k <= NFFT / 2; k++) p[k] = re[k] * re[k] + im[k] * im[k];
  return p;
}

/** Autocorrelation of the Hann window itself, to undo its taper on lags. */
const WINDOW_ACF = (() => {
  const p = powerSpectrum(new Float32Array(FRAME).fill(1));
  const r = inverseToAcf(p);
  const r0 = r[0];
  return r.map((v) => v / r0);
})();

function inverseToAcf(power: Float64Array): Float64Array {
  const re = new Float64Array(NFFT);
  const im = new Float64Array(NFFT);
  for (let k = 0; k <= NFFT / 2; k++) re[k] = power[k];
  for (let k = 1; k < NFFT / 2; k++) re[NFFT - k] = power[k];
  fft(re, im, true);
  return re.slice(0, NFFT / 4);
}

/**
 * YIN from a power spectrum: autocorrelation by inverse FFT, corrected for
 * the window, turned into YIN's difference function. Null when unpitched.
 */
export function pitchFromPower(power: Float64Array, sampleRate: number): PitchEstimate | null {
  const acf = inverseToAcf(power);
  if (!(acf[0] > 0)) return null;
  const minTau = Math.floor(sampleRate / MAX_HZ);
  const maxTau = Math.min(Math.floor(sampleRate / MIN_HZ), acf.length - 2, Math.floor(FRAME / 2));
  const d = new Float64Array(maxTau + 2);
  for (let t = 1; t <= maxTau + 1; t++) d[t] = Math.max(0, 2 * (1 - acf[t] / WINDOW_ACF[t] / acf[0]));
  const c = new Float64Array(maxTau + 2);
  c[0] = 1;
  let run = 0;
  for (let t = 1; t <= maxTau + 1; t++) {
    run += d[t];
    c[t] = run === 0 ? 1 : (d[t] * t) / run;
  }
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (c[t] < YIN_THRESHOLD) {
      while (t + 1 <= maxTau && c[t + 1] < c[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 1) return null;
  const s0 = c[tau - 1];
  const s1 = c[tau];
  const s2 = c[tau + 1];
  const den = 2 * (2 * s1 - s2 - s0);
  const hz = sampleRate / (tau + (den ? (s2 - s0) / den : 0));
  if (hz < MIN_HZ || hz > MAX_HZ) return null;
  return { hz, clarity: Math.max(0, Math.min(1, 1 - s1)) };
}

const MAX_LAG_FRAMES = 60; // ≥500ms at 60 or 120 frames/s
const LAG_MEMORY = 0.997; // ~5s: a steady estimate

function newLagStats() {
  return {
    micMean: 0,
    micVar: 1e-9,
    refMean: new Float64Array(MAX_LAG_FRAMES + 1),
    refVar: new Float64Array(MAX_LAG_FRAMES + 1).fill(1e-9),
    cov: new Float64Array(MAX_LAG_FRAMES + 1),
  };
}

export class DroneCanceller {
  private micAvg: Float64Array | null = null; // mic power while only the tanpura plays (long average)
  private refAvg: Float64Array | null = null; // tanpura output power over the same frames
  private refSmoothed: Float64Array | null = null;
  private ratioSmoothed = 0;
  private floorBuckets: { t: number; min: number }[] = []; // per-second minima of mic/tanpura loudness
  private startMs: number | null = null;
  private lastMs: number | null = null;
  private refHistory: Float64Array[] = []; // newest first
  private refLevels: number[] = []; // log loudness, newest first
  private lagStats = newLagStats();
  /** Measured delay, in frames, from the tanpura's output to the mic. */
  lag = 0;

  private sampleRate: number;

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate;
  }

  /**
   * One frame of mic audio, and the same moment of the tanpura's own output
   * (null when no tanpura is playing), and the loudness below which a frame
   * is silence (utils/inputLevel). Returns the singer's pitch, or null.
   */
  process(mic: Float32Array, ref: Float32Array | null, minRms = SILENCE_RMS, tMs?: number): PitchEstimate | null {
    // The browser calls this 60 or 120 times a second depending on the screen,
    // so all timing is in milliseconds, not frames.
    const now = tMs ?? (this.lastMs ?? 0) + 1000 / 60;
    const dt = this.lastMs == null ? 1000 / 60 : Math.min(200, Math.max(1, now - this.lastMs));
    this.lastMs = now;
    const plain = detectPitch(mic, this.sampleRate, minRms);
    if (!ref || rms(ref) < 1e-4) {
      this.reset();
      return plain;
    }
    const pm = powerSpectrum(mic);
    const pr = this.alignToMic(powerSpectrum(ref), pm);
    // The tanpura reaches the mic late (20ms laptop speakers, up to 250ms
    // Bluetooth) and with room echo: compare with a smoothed tanpura spectrum,
    // never one exact moment of it.
    const rs = this.refSmoothed ?? pr.slice();
    for (let k = 0; k < rs.length; k++) rs[k] = REF_SMOOTH * rs[k] + (1 - REF_SMOOTH) * pr[k];
    this.refSmoothed = rs;

    let micTotal = 0;
    let refTotal = 0;
    for (let k = 0; k < pm.length; k++) {
      micTotal += pm[k];
      refTotal += rs[k];
    }
    // Mic loudness relative to the tanpura's, and the floor of that ratio.
    const ratio = micTotal / (refTotal + 1e-30);
    const a = 1 - Math.exp(-dt / RATIO_SMOOTH_MS);
    this.ratioSmoothed = this.ratioSmoothed === 0 ? ratio : this.ratioSmoothed + a * (ratio - this.ratioSmoothed);
    if (this.startMs == null) this.startMs = now;
    const starting = now - this.startMs < LEARN_MS;
    const buckets = this.floorBuckets;
    if (!starting) {
      const last = buckets[buckets.length - 1];
      if (!last || now - last.t >= FLOOR_BUCKET_MS) buckets.push({ t: now, min: this.ratioSmoothed });
      else last.min = Math.min(last.min, this.ratioSmoothed);
      while (buckets.length && now - buckets[0].t > FLOOR_MEMORY_MS) buckets.shift();
    }
    let floor = Infinity;
    for (const b of buckets) floor = Math.min(floor, b.min);

    let modelPred = 0;
    if (this.micAvg && this.refAvg) {
      let rm = 0;
      for (let k = 0; k < rs.length; k++) rm = Math.max(rm, this.refAvg[k]);
      for (let k = 0; k < rs.length; k++) if (this.refAvg[k] > REF_FLOOR * rm) modelPred += (this.micAvg[k] * rs[k]) / this.refAvg[k];
    }
    // <=: digital silence counts
    const quiet = this.ratioSmoothed <= QUIET_ABOVE_FLOOR * floor || micTotal <= MODEL_QUIET * modelPred;

    if (quiet || starting || !this.micAvg || !this.refAvg) {
      // Learn how strongly each frequency of the tanpura reaches the mic from
      // long averages, so the plucks' timing (and the delay) doesn't matter.
      const ma = this.micAvg ?? pm.slice();
      const ra = this.refAvg ?? rs.slice();
      const rate = 1 - Math.exp(-dt / (starting ? LEARN_TAU_MS / 5 : LEARN_TAU_MS));
      for (let k = 0; k < pm.length; k++) {
        ma[k] += rate * (pm[k] - ma[k]);
        ra[k] += rate * (rs[k] - ra[k]);
      }
      this.micAvg = ma;
      this.refAvg = ra;
    }
    if (starting) return null;

    const ma = this.micAvg!;
    const ra = this.refAvg!;
    let refMax = 0;
    for (let k = 0; k < ra.length; k++) refMax = Math.max(refMax, ra[k]);
    let predTotal = 0;
    const bleed = new Float64Array(pm.length);
    for (let k = 0; k < pm.length; k++) {
      if (ra[k] <= REF_FLOOR * refMax) continue;
      // Expected tanpura power in this bin now: its quiet-time average at the
      // mic, scaled by how loud the tanpura is playing it right now.
      bleed[k] = (ma[k] * rs[k]) / ra[k];
      predTotal += bleed[k];
    }
    let left = 0;
    for (let k = 0; k < pm.length; k++) left += Math.max(pm[k] - OVER_SUBTRACT * bleed[k], 0);
    if (left < VOICE_PRESENT * predTotal) return null;
    // Tanpura not reaching the mic (headphones): plain detector.
    if (predTotal < NEGLIGIBLE_BLEED * micTotal) return plain;

    const cleanedPower = new Float64Array(pm.length);
    for (let k = 0; k < pm.length; k++) cleanedPower[k] = Math.max(pm[k] - OVER_SUBTRACT * bleed[k], FLOOR * pm[k]);
    const cleaned = pitchFromPower(cleanedPower, this.sampleRate);
    // No falling back to the plain detector: with the tanpura in the mic, its
    // clearest pitch is usually the tanpura's own Sa.
    return cleaned && cleaned.clarity >= CLEANED_CLEAR ? cleaned : null;
  }

  /**
   * The tanpura reaches the mic late: ~20ms through laptop speakers, 100-250ms
   * through Bluetooth. Its plucks make its loudness rise and fall, and the
   * mic's loudness does the same, later; the lag where the two match best is
   * the delay. Returns the tanpura's spectrum from that long ago (the loudest
   * of it ±2 frames, as browser frame timing jitters).
   */
  private alignToMic(prNow: Float64Array, pm: Float64Array): Float64Array {
    let refLevel = 0;
    let micLevel = 0;
    for (let k = 0; k < prNow.length; k++) {
      refLevel += prNow[k];
      micLevel += pm[k];
    }
    this.refHistory.unshift(prNow);
    this.refLevels.unshift(Math.log(refLevel + 1e-20));
    if (this.refHistory.length > MAX_LAG_FRAMES + 2) {
      this.refHistory.pop();
      this.refLevels.pop();
    }
    const st = this.lagStats;
    const a = 1 - LAG_MEMORY;
    const m = Math.log(micLevel + 1e-20);
    st.micMean += a * (m - st.micMean);
    const dm = m - st.micMean;
    st.micVar += a * (dm * dm - st.micVar);
    let best = -Infinity;
    for (let L = 0; L < this.refLevels.length && L <= MAX_LAG_FRAMES; L++) {
      const dr = this.refLevels[L] - (st.refMean[L] += a * (this.refLevels[L] - st.refMean[L]));
      st.refVar[L] += a * (dr * dr - st.refVar[L]);
      st.cov[L] += a * (dm * dr - st.cov[L]);
      const corr = st.cov[L] / Math.sqrt(st.micVar * st.refVar[L] + 1e-30);
      if (corr > best) {
        best = corr;
        this.lag = L;
      }
    }
    const out = this.refHistory[Math.min(this.lag, this.refHistory.length - 1)].slice();
    for (let L = this.lag - 2; L <= this.lag + 2; L++) {
      const p = this.refHistory[L];
      if (p) for (let k = 0; k < out.length; k++) out[k] = Math.max(out[k], p[k]);
    }
    return out;
  }

  reset(): void {
    this.micAvg = null;
    this.refAvg = null;
    this.refSmoothed = null;
    this.ratioSmoothed = 0;
    this.floorBuckets = [];
    this.startMs = null;
    this.lastMs = null;
    this.refHistory = [];
    this.refLevels = [];
    this.lagStats = newLagStats();
    this.lag = 0;
  }
}
