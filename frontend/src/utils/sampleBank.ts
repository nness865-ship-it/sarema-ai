/**
 * Loads and caches real audio samples (tabla bol strokes, tanpura drone)
 * as decoded AudioBuffers, for playback via Web Audio. Sources are real
 * recordings (MIT-licensed, see public/samples/CREDITS.txt), not synthesis.
 */

const cache = new Map<string, Promise<AudioBuffer>>();

export function loadSample(ctx: AudioContext, url: string): Promise<AudioBuffer> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => r.arrayBuffer())
      .then((buf) => ctx.decodeAudioData(buf));
    cache.set(url, p);
  }
  return p;
}

/** Plays a one-shot sample at a given playback rate (semitone shift via rate = 2^(semitones/12)). */
export function playSample(
  ctx: AudioContext,
  destination: AudioNode,
  buffer: AudioBuffer,
  startTime: number,
  playbackRate: number,
  gain: number
): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = playbackRate;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(destination);
  src.start(startTime);
  return src;
}

/** Starts a seamlessly-looping sample (for the tanpura drone), returns the
 * source node so the caller can stop() it later. */
export function loopSample(
  ctx: AudioContext,
  destination: AudioNode,
  buffer: AudioBuffer,
  playbackRate: number,
  gain: number
): { source: AudioBufferSourceNode; gainNode: GainNode } {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.playbackRate.value = playbackRate;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(destination);
  src.start();
  return { source: src, gainNode: g };
}

export function semitoneRatio(semitones: number): number {
  return Math.pow(2, semitones / 12);
}
