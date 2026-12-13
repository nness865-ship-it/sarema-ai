/**
 * Tanpura signal helpers: a gapless loop and the "Sa & Pa clarity" EQ.
 * Pure functions (plus one AudioBuffer builder) so they can be unit tested.
 */

/** Default length of the blend at the loop point. Long enough to span a
 * pluck's decay so there's no audible seam; short relative to a cycle. */
export const LOOP_CROSSFADE_SECONDS = 1.5;

/**
 * Makes `data[0 .. loopLength)` loop without a gap or click.
 *
 * The audio that would have come right after the loop point,
 * data[loopLength .. loopLength + crossfade), is blended into the first
 * `crossfade` samples with an equal-power curve. When playback wraps from
 * the last sample back to the first, the next sample it hears is exactly
 * what followed in the original recording, so the wrap is continuous and the
 * level never dips. (The old approach faded the recording's start up from
 * silence, so every cycle restarted with ~0.1s of near-silence and a click.)
 *
 * Needs `loopLength + crossfade <= data.length`; callers shorten the loop
 * (see seamlessLoopLength) when the recording has no audio left after it.
 */
export function crossfadeLoop(data: Float32Array, loopLength: number, crossfade: number): Float32Array<ArrayBuffer> {
  const len = Math.max(1, Math.min(loopLength, data.length));
  const x = Math.max(0, Math.min(crossfade, len, data.length - len));
  const out = new Float32Array(len);
  out.set(data.subarray(0, len));
  for (let i = 0; i < x; i++) {
    const t = (i + 0.5) / x;
    const fadeIn = Math.sin((t * Math.PI) / 2);
    const fadeOut = Math.cos((t * Math.PI) / 2);
    out[i] = data[i] * fadeIn + data[len + i] * fadeOut;
  }
  return out;
}

/** Loop length in samples for a requested cycle, leaving room for the crossfade tail. */
export function seamlessLoopLength(totalSamples: number, cycleSamples: number, crossfadeSamples: number): number {
  return Math.max(1, Math.min(cycleSamples, totalSamples - crossfadeSamples));
}

/** A new AudioBuffer holding the first `cycleSeconds` of `buffer`, made gapless. */
export function makeSeamlessLoop(
  ctx: BaseAudioContext,
  buffer: AudioBuffer,
  cycleSeconds: number,
  crossfadeSeconds = LOOP_CROSSFADE_SECONDS,
): AudioBuffer {
  const sr = buffer.sampleRate;
  const crossfade = Math.min(Math.round(crossfadeSeconds * sr), Math.floor(buffer.length / 3));
  const length = seamlessLoopLength(buffer.length, Math.round(cycleSeconds * sr), crossfade);
  const out = ctx.createBuffer(buffer.numberOfChannels, length, sr);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    out.copyToChannel(crossfadeLoop(buffer.getChannelData(ch), length, crossfade), ch);
  }
  return out;
}

export interface EqBand {
  frequency: number;
  gainDb: number;
  q: number;
}

/** Number of peaking filters saPaClarityBands returns (fixed, so filters can be updated in place). */
export const CLARITY_BAND_COUNT = 10;

/**
 * Peaking-EQ bands that make Sa and the second string (Pa or Ma) stand out,
 * for a tanpura sounding at `saHz`, scaled by `amount` (0 = off, 1 = full).
 *
 * A real tanpura's loudest partials aren't Sa or Pa at all: the jawari
 * (buzzing bridge) makes the 5th and 7th harmonics — a high Ga and a flat
 * komal Ni — the strongest thing in the spectrum (measured on the app's
 * recordings: ~28% and ~22% of the energy vs Sa ~12%, Pa ~18%). So this
 * lifts Sa (kharaj, madhya, taar), the second string's fundamental and
 * octave, and the shared Sa-3rd / Pa-4th harmonic at 3×Sa (Pa) — and dips
 * those jawari overtones. Tuned on the real recordings (share of the sound
 * that is Sa / Pa / everything else): off 12/18/70%, 0.4 → 33/34/33%,
 * 0.67 → 47/40/13%, 1.0 → 55/42/3%, with Sa still the anchor. The filters
 * make it louder; clarityMakeupDb gives the matching volume correction.
 */
export function saPaClarityBands(saHz: number, second: "Pa" | "Ma", amount: number): EqBand[] {
  // Slider 0..1 maps to filter strength 0..1.5 (full = Sa +18dB, buzz -12dB).
  // Beyond 1.5 nothing more is gained: Sa + Pa are already ~97% of the sound.
  const strength = 1.5 * Math.max(0, Math.min(1, amount));
  const boost = 12 * strength;
  const cut = -8 * strength;
  const ratio = second === "Pa" ? 0.75 : 2 / 3; // mandra Pa / mandra Ma
  // Pa's strongest partial sits at 3×Sa; Ma's equivalent (its 4th) at 8/3×Sa.
  const secondHigh = second === "Pa" ? 3 * saHz : 4 * ratio * saHz;
  return [
    { frequency: saHz / 2, gainDb: boost, q: 4 },
    { frequency: saHz, gainDb: boost, q: 4 },
    { frequency: 2 * saHz, gainDb: boost * 0.8, q: 4 },
    // the second string gets more lift than Sa: it's one string against
    // Sa's three, and at strong settings it otherwise plateaus while Sa climbs
    { frequency: ratio * saHz, gainDb: boost * 1.5, q: 4 },
    { frequency: 2 * ratio * saHz, gainDb: boost * 1.2, q: 4 },
    { frequency: secondHigh, gainDb: boost, q: 5 },
    { frequency: 2.5 * saHz, gainDb: cut, q: 6 }, // jawari: 5th harmonic of kharaj Sa (taar Ga, -14c)
    { frequency: 3.5 * saHz, gainDb: cut, q: 6 }, // 7th of kharaj Sa (komal Ni, -31c)
    { frequency: 5 * saHz, gainDb: cut, q: 6 }, // 5th of madhya Sa
    { frequency: 7 * saHz, gainDb: cut, q: 6 }, // 7th of madhya Sa
  ];
}

/**
 * Volume correction (dB, negative) that keeps the tanpura's loudness the same
 * at any clarity setting. Measured RMS increase of the clarity EQ on the
 * app's tanpura recordings: +0.3 / +1.8 / +4.4 / +8.2 / +13.1 dB at
 * 20 / 40 / 60 / 80 / 100% — within ±0.2dB across keys — which 13.1·a^2.3
 * fits to within ~0.4dB.
 */
export function clarityMakeupDb(amount: number): number {
  const a = Math.max(0, Math.min(1, amount));
  return -13.1 * Math.pow(a, 2.3);
}

export interface DroneTone {
  frequency: number;
  /** Relative level of this tone within the pure-tone layer. */
  weight: number;
}

/**
 * Level of the second-string tone (Pa or Ma) relative to Sa's, per tanpura
 * recording, so Sa and Pa/Ma come out EQUALLY loud. Each recording has its
 * own Sa/Pa string balance, so one fixed level left Pa anywhere from 0.6x to
 * 0.95x of Sa depending on the key. These were calibrated on the actual
 * files (bass setting and default guide level included): for each, the level
 * where Sa and Pa/Ma — counting only each note's own partials, A-weighted —
 * are equal, taking the middle ground between headphones and laptop
 * speakers. Result: within ~5-10% of equal on both for most keys, ~20% for
 * the lowest Pa keys (G2, G#2), where the two kinds of speaker disagree most.
 */
export const SECOND_STRING_BALANCE: Record<"Pa" | "Ma", Record<string, number>> = {
  Pa: { c: 1.3, db: 1.28, d: 1.14, eb: 1.14, e: 1.16, f: 1.01, gb: 1.35, g: 1.56, ab: 1.62, a: 0.97, bb: 1.23, b: 1.3 },
  Ma: { c: 0.78, db: 0.77, d: 0.78, eb: 0.76, e: 0.77, gb: 0.71, g: 0.7, ab: 0.77, a: 0.75, bb: 0.75, b: 0.78 },
};

/**
 * Steady reference tones mixed into the real tanpura: madhya Sa and the
 * second string in the octave the singer sings it (madhya Pa = 1.5×Sa, or
 * madhya Ma = 4/3×Sa), so singing Sa or Pa in tune locks onto them. Only
 * these two: low synthesized tones (kharaj Sa, mandra Pa) made it sound like
 * a bassy reed organ, and the real tanpura already supplies the low strings.
 * `secondWeight` sets the Pa/Ma tone relative to Sa's (see SECOND_STRING_BALANCE).
 */
export function droneTones(saHz: number, second: "Pa" | "Ma", secondWeight = 1.15): DroneTone[] {
  const ratio = second === "Pa" ? 1.5 : 4 / 3;
  return [
    { frequency: saHz, weight: 1 },
    { frequency: saHz * ratio, weight: secondWeight },
  ];
}

/**
 * Tone shape: fundamental plus gentle 2nd-4th harmonics. A near-pure sine
 * at Pa (e.g. 165Hz for Sa = A2) is mostly below what laptop and phone
 * speakers can play — measured through a speaker+ear model, Pa was ~9% of
 * what's heard; these low harmonics bring it to ~27%. Nothing from the 5th
 * harmonic up: strong high/odd harmonics are what sounded like a reed organ.
 */
export const DRONE_TONE_HARMONICS = [1, 0.5, 0.15, 0.25];

/** Peak of a waveform built from sine harmonics (index 0 = fundamental). */
export function wavePeak(amps: number[], samples = 2048): number {
  let peak = 0;
  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    let v = 0;
    for (let h = 0; h < amps.length; h++) if (amps[h]) v += amps[h] * Math.sin(2 * Math.PI * (h + 1) * t);
    peak = Math.max(peak, Math.abs(v));
  }
  return peak;
}

/**
 * Gain for the steady-tone layer, relative to the tanpura recording's RMS
 * (`tanpuraRms`). Measured with the natural (unfiltered) tanpura at Sa = C3:
 * at the default amount 0.6, Sa never drops below ~93% of its typical level
 * and Pa below ~84% — no gaps between plucks — while the real tanpura's own
 * overtones still make up ~16% of the sound.
 */
export function droneToneGain(amount: number, tanpuraRms: number): number {
  const a = Math.max(0, Math.min(1, amount));
  return a * tanpuraRms * 1.75;
}

/** RMS of an AudioBuffer channel, sampled sparsely (it's only for level matching). */
export function sampledRms(data: Float32Array, step = 16): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += step) {
    sum += data[i] * data[i];
    n++;
  }
  return n ? Math.sqrt(sum / n) : 0;
}
