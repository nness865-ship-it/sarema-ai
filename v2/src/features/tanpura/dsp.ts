/**
 * Tanpura sample selection and gapless looping. Pure, unit-tested.
 *
 * The bundled recordings (ragajunglism.org) are whole tanpuras, one per key:
 * C..F have Sa in octave 3, F#..B in octave 2. Any other Sa is reached by
 * shifting the NEAREST recording, so the pluck timing stays natural.
 */
import { NOTE_NAMES, type NoteName } from "@/core/music/swar";

export type SecondString = "Pa" | "Ma";

const KEY_FILE: Record<NoteName, string> = {
  C: "c", "C#": "db", D: "d", "D#": "eb", E: "e", F: "f",
  "F#": "gb", G: "g", "G#": "ab", A: "a", "A#": "bb", B: "b",
};

/** The Sa–Ma set has no F recording. */
const MA_MISSING = new Set(["f"]);

export function recordedMidi(noteIndex: number): number {
  return noteIndex <= 5 ? 48 + noteIndex : 36 + noteIndex;
}

export interface Recording {
  file: string;
  /** playbackRate to land exactly on the target Sa (incl. fine cents) */
  rate: number;
  /** semitones shifted from the original */
  shift: number;
}

export function pickRecording(note: NoteName, octave: number, second: SecondString, cents = 0): Recording {
  const target = (octave + 1) * 12 + NOTE_NAMES.indexOf(note) + cents / 100;
  let best: Recording = { file: "", rate: 1, shift: Infinity };
  NOTE_NAMES.forEach((name, i) => {
    const key = KEY_FILE[name];
    if (second === "Ma" && MA_MISSING.has(key)) return;
    const shift = target - recordedMidi(i);
    if (Math.abs(shift) < Math.abs(best.shift)) {
      best = { file: `${second === "Pa" ? "tanpura_keys" : "tanpura_keys_sama"}/${key}.mp3`, rate: Math.pow(2, shift / 12), shift };
    }
  });
  return best;
}

/**
 * Makes data[0..len) loop seamlessly: the audio that followed the loop
 * point is blended into the start with an equal-power curve, so the wrap
 * continues exactly what the recording would have played next.
 */
export function crossfadeLoop(data: Float32Array, loopLength: number, crossfade: number): Float32Array<ArrayBuffer> {
  const len = Math.max(1, Math.min(loopLength, data.length));
  const x = Math.max(0, Math.min(crossfade, len, data.length - len));
  const out = new Float32Array(len);
  out.set(data.subarray(0, len));
  for (let i = 0; i < x; i++) {
    const t = (i + 0.5) / x;
    out[i] = data[i] * Math.sin((t * Math.PI) / 2) + data[len + i] * Math.cos((t * Math.PI) / 2);
  }
  return out;
}

export function makeSeamlessLoop(ctx: BaseAudioContext, buffer: AudioBuffer, crossfadeSeconds = 1.5): AudioBuffer {
  const sr = buffer.sampleRate;
  const x = Math.min(Math.round(crossfadeSeconds * sr), Math.floor(buffer.length / 3));
  const len = Math.max(1, buffer.length - x);
  const out = ctx.createBuffer(buffer.numberOfChannels, len, sr);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) out.copyToChannel(crossfadeLoop(buffer.getChannelData(ch), len, x), ch);
  return out;
}

/** Short, dark room impulse for a little air around the drone. */
export function roomImpulse(ctx: BaseAudioContext, seconds = 2.2, decay = 3.2): AudioBuffer {
  const len = Math.round(seconds * ctx.sampleRate);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp = lp * 0.82 + (Math.random() * 2 - 1) * 0.18; // darken
      d[i] = lp * Math.pow(1 - i / len, decay);
    }
  }
  return ir;
}
