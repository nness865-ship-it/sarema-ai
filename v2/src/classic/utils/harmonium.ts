/**
 * Real harmonium note playback — see public/samples/CREDITS_harmonium.txt.
 * 39 real recordings cover every semitone from C2 to D5; a request outside
 * that range reuses the same pitch-class recording from the nearest octave,
 * shifted by a whole number of octaves only (never a fractional-semitone
 * pitch shift), to keep the timbre close to the real instrument.
 */

const NOTE_LETTERS = ["c", "cs", "d", "ds", "e", "f", "fs", "g", "gs", "a", "as", "b"];

export const HARMONIUM_MIN_MIDI = 36; // c2
export const HARMONIUM_MAX_MIDI = 74; // d5

export function hzToMidi(hz: number): number {
  return 69 + 12 * Math.log2(hz / 440);
}

function harmoniumFileForMidi(midi: number): string {
  const letter = NOTE_LETTERS[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `/samples/harmonium/${letter}${octave}.mp3`;
}

export interface HarmoniumSample {
  file: string;
  /** Playback rate to apply — 1 unless the requested pitch was outside the
   * recorded range, in which case it's a whole power of two (octave shift). */
  rate: number;
}

export function resolveHarmoniumSample(targetHz: number): HarmoniumSample {
  const rounded = Math.round(hzToMidi(targetHz));
  if (rounded >= HARMONIUM_MIN_MIDI && rounded <= HARMONIUM_MAX_MIDI) {
    return { file: harmoniumFileForMidi(rounded), rate: 1 };
  }
  let candidate = rounded;
  while (candidate > HARMONIUM_MAX_MIDI) candidate -= 12;
  while (candidate < HARMONIUM_MIN_MIDI) candidate += 12;
  const octaveShift = (rounded - candidate) / 12;
  return { file: harmoniumFileForMidi(candidate), rate: Math.pow(2, octaveShift) };
}

/**
 * Plays a slice of a real harmonium note recording for a fixed duration with
 * its own short attack/release envelope — the underlying sample sustains for
 * ~2.6s, far longer than one phrase note, so each playback gets its own fade
 * rather than letting consecutive notes ring over each other.
 */
export function playHarmoniumNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  buffer: AudioBuffer,
  startTime: number,
  rate: number,
  duration: number,
  gain = 0.5
): void {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;

  const env = ctx.createGain();
  const attack = Math.min(0.02, duration * 0.2);
  const release = Math.min(0.12, duration * 0.4);
  env.gain.setValueAtTime(0, startTime);
  env.gain.linearRampToValueAtTime(gain, startTime + attack);
  env.gain.setValueAtTime(gain, Math.max(startTime + attack, startTime + duration - release));
  env.gain.linearRampToValueAtTime(0, startTime + duration);

  src.connect(env).connect(destination);
  src.start(startTime);
  src.stop(startTime + duration + 0.05);
}
