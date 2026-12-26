import { audio } from "@/core/audio/engine";

/** Real harmonium recordings: every semitone C2..D5 (donyaquick, Freesound CC0). */
const LETTERS = ["c", "cs", "d", "ds", "e", "f", "fs", "g", "gs", "a", "as", "b"];
const MIN_MIDI = 36;
const MAX_MIDI = 74;

/** The recording to use for a (possibly fractional) MIDI pitch, and the rate that lands on it exactly. */
export function sampleFor(midiExact: number): { file: string; rate: number } {
  let m = Math.round(midiExact);
  let octaves = 0;
  while (m > MAX_MIDI) { m -= 12; octaves++; }
  while (m < MIN_MIDI) { m += 12; octaves--; }
  const file = `harmonium/${LETTERS[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}.mp3`;
  return { file, rate: Math.pow(2, octaves + (midiExact - Math.round(midiExact)) / 12) };
}

export const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);

// ------------------------------------------------------------------ tone

/**
 * How the harmonium sounds, shared by the Harmonium tool and the trainer.
 * reeds: 1 = one reed set; 2 = + a second set tuned a few cents apart (the
 * slow beating that makes a harmonium shimmer); 3 = + the lower-octave
 * "male" reed for body. room: how much of the hall you hear.
 */
export interface HarmoniumTone { reeds: 1 | 2 | 3; room: number }
const TONE_KEY = "sarema2:harmonium-tone";
let tone: HarmoniumTone = (() => {
  try {
    return { reeds: 3, room: 0.35, ...JSON.parse(localStorage.getItem(TONE_KEY) ?? "{}") } as HarmoniumTone;
  } catch {
    return { reeds: 3, room: 0.35 };
  }
})();
export const getHarmoniumTone = () => tone;
export function setHarmoniumTone(t: Partial<HarmoniumTone>) {
  tone = { ...tone, ...t };
  try { localStorage.setItem(TONE_KEY, JSON.stringify(tone)); } catch { /* */ }
  if (fx) fx.wet.gain.setTargetAtTime(tone.room * 0.9, audio.ctx.currentTime, 0.05);
}

/** A soft synthetic hall: decaying stereo noise with the highs dying first. */
function hallImpulse(ctx: BaseAudioContext, seconds = 2.4) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      const k = 0.25 + 0.7 * Math.exp(-t * 2.2); // darker as it decays
      lp = lp + k * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * Math.pow(1 - i / n, 2.2) * (t < 0.012 ? t / 0.012 : 1);
    }
  }
  return ir;
}

let fx: { input: GainNode; wet: GainNode } | null = null;
/** Warm EQ + hall, feeding the melody bus. Built once. */
function harmoniumFx(dest: AudioNode) {
  if (fx) return fx.input;
  const ctx = audio.ctx;
  const input = ctx.createGain();
  const body = ctx.createBiquadFilter();
  body.type = "lowshelf"; body.frequency.value = 220; body.gain.value = 4.5;
  const box = ctx.createBiquadFilter();
  box.type = "peaking"; box.frequency.value = 2600; box.Q.value = 0.9; box.gain.value = -2.5;
  const air = ctx.createBiquadFilter();
  air.type = "highshelf"; air.frequency.value = 7500; air.gain.value = -4;
  input.connect(body).connect(box).connect(air);
  const dry = ctx.createGain();
  dry.gain.value = 0.85;
  air.connect(dry).connect(dest);
  const verb = ctx.createConvolver();
  verb.buffer = hallImpulse(ctx);
  const pre = ctx.createDelay(0.1);
  pre.delayTime.value = 0.022;
  const wet = ctx.createGain();
  wet.gain.value = tone.room * 0.9;
  air.connect(pre).connect(verb).connect(wet).connect(dest);
  fx = { input, wet };
  return input;
}

export async function preloadHarmonium(midis: number[]) {
  const all = new Set<string>();
  for (const m of midis) {
    all.add(sampleFor(m).file);
    all.add(sampleFor(m - 12).file);
  }
  await Promise.allSettled([...all].map((f) => audio.load(`./samples/${f}`)));
}

export interface Reeds {
  /** gain node for the envelope */
  env: GainNode;
  stop: (at: number) => void;
}

/**
 * Starts one note on all the reed sets at `when`. With `hold` the steady middle
 * of each reed loops, so the note sustains until stopped.
 */
export async function startReeds(midi: number, when: number, dest: AudioNode, hold: boolean, duration = 0): Promise<Reeds> {
  const ctx = audio.ctx;
  const out = harmoniumFx(dest);
  const env = ctx.createGain();
  env.gain.value = 0;
  env.connect(out);
  const layers: { m: number; detune: number; g: number; pan: number }[] = [{ m: midi, detune: 0, g: 1, pan: 0 }];
  if (tone.reeds >= 2) layers.push({ m: midi, detune: 6, g: 0.55, pan: 0.25 });
  if (tone.reeds >= 3) layers.push({ m: midi - 12, detune: -2, g: 0.42, pan: -0.25 });
  const norm = 1 / Math.sqrt(layers.reduce((a, l) => a + l.g * l.g, 0));
  const srcs: AudioBufferSourceNode[] = [];
  const start = Math.max(when, ctx.currentTime);
  await Promise.all(
    layers.map(async (l) => {
      const { file, rate } = sampleFor(l.m);
      const buf = await audio.load(`./samples/${file}`);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      src.detune.value = l.detune;
      if (hold || duration * rate > buf.duration - 0.5) {
        src.loop = true;
        src.loopStart = Math.min(0.6, buf.duration * 0.3);
        src.loopEnd = Math.max(src.loopStart + 0.3, buf.duration - 0.4);
      }
      const g = ctx.createGain();
      g.gain.value = l.g * norm;
      const p = ctx.createStereoPanner();
      p.pan.value = l.pan;
      src.connect(g).connect(p).connect(env);
      src.start(start);
      srcs.push(src);
    }),
  );
  return {
    env,
    stop: (at) => srcs.forEach((s) => { try { s.stop(at); } catch { /* not started */ } }),
  };
}

/**
 * Schedules one harmonium note at an exact clock time (the trainer, lessons).
 * Long notes loop the steady middle of the reed so aalap can hold for many beats.
 */
export async function playHarmonium(midi: number, when: number, duration: number, gain: number, dest: AudioNode) {
  const ctx = audio.ctx;
  const r = await startReeds(midi, when, dest, false, duration);
  const start = Math.max(when, ctx.currentTime);
  const a = Math.min(0.03, duration * 0.2);
  const rel = Math.min(0.12, duration * 0.3);
  r.env.gain.setValueAtTime(0, start);
  r.env.gain.linearRampToValueAtTime(gain, start + a);
  r.env.gain.setValueAtTime(gain, Math.max(start + a, start + duration - rel));
  r.env.gain.linearRampToValueAtTime(0, start + duration);
  r.stop(start + duration + 0.05);
}
