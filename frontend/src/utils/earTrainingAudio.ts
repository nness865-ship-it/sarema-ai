import { getAudioContext } from "./riyazAudio";
import { createAmbientChain } from "./ambience";
import { loadSample } from "./sampleBank";
import { playHarmoniumNote, resolveHarmoniumSample } from "./harmonium";

const NOTE_SECONDS = 0.55;
const GAP_SECONDS = 0.15;

/** Plays a sequence of semitone offsets from a tonic on the real harmonium
 * samples (Ch.30's ear-training exercises reuse the exact same instrument
 * every other Riyaz Studio tool plays on) and resolves once playback ends,
 * so a quiz component can sequence "play, then show choices" cleanly. */
export async function playSemitoneSequence(tonicHz: number, semitoneOffsets: number[]): Promise<void> {
  const ctx = getAudioContext();
  const outputGain = ctx.createGain();
  outputGain.gain.value = 0.9;
  outputGain.connect(ctx.destination);
  const tone = createAmbientChain(ctx, outputGain, {
    bassBoostDb: 8,
    bassBoostFrequency: 180,
    airBoostDb: -1,
    reverbMix: 0.12,
    reverbDecaySeconds: 1.2,
  });

  const resolved = semitoneOffsets.map((s) => resolveHarmoniumSample(tonicHz * Math.pow(2, s / 12)));
  const files = Array.from(new Set(resolved.map((r) => r.file)));
  const buffers = new Map(await Promise.all(files.map(async (f) => [f, await loadSample(ctx, f)] as const)));

  const startTime = ctx.currentTime + 0.1;
  resolved.forEach((r, i) => {
    const buffer = buffers.get(r.file);
    const onsetTime = startTime + i * (NOTE_SECONDS + GAP_SECONDS);
    if (buffer) playHarmoniumNote(ctx, tone.input, buffer, onsetTime, r.rate, NOTE_SECONDS * 0.95, 0.6);
  });

  const totalSeconds = startTime - ctx.currentTime + semitoneOffsets.length * (NOTE_SECONDS + GAP_SECONDS);
  await new Promise((resolve) => setTimeout(resolve, totalSeconds * 1000));
}
