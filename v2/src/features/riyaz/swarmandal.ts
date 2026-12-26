import { audio } from "@/core/audio/engine";

/**
 * Swarmandal: a plucked-string strum synthesised with Karplus–Strong (there
 * are no bundled recordings). Strings are tuned to the raga's notes, so the
 * shimmer at each sam only ever contains notes of the raga.
 */
const cache = new Map<string, AudioBuffer>();

export function pluck(ctx: BaseAudioContext, hz: number, seconds = 2.4): AudioBuffer {
  const key = `${Math.round(hz * 100)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const sr = ctx.sampleRate;
  const n = Math.round(seconds * sr);
  const buf = ctx.createBuffer(1, n, sr);
  const out = buf.getChannelData(0);
  const period = Math.max(2, Math.round(sr / hz));
  const ring = new Float32Array(period);
  // bright, slightly filtered burst
  let lp = 0;
  for (let i = 0; i < period; i++) {
    lp = lp * 0.3 + (Math.random() * 2 - 1) * 0.7;
    ring[i] = lp;
  }
  const decay = 0.9965 + Math.min(0.003, 60 / hz / 1000);
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const next = (idx + 1) % period;
    const v = ring[idx];
    out[i] = v * 0.5;
    ring[idx] = decay * 0.5 * (v + ring[next]);
    idx = next;
  }
  // gentle fade at the end
  const tail = Math.round(0.2 * sr);
  for (let i = 0; i < tail; i++) out[n - tail + i] *= 1 - i / tail;
  cache.set(key, buf);
  return buf;
}

/** Strums the given frequencies upwards from `when`. */
export function strum(freqs: number[], when: number, gain: number, dest: AudioNode, gap = 0.045) {
  const ctx = audio.ctx;
  freqs.forEach((hz, i) => {
    const src = ctx.createBufferSource();
    src.buffer = pluck(ctx, hz);
    const g = ctx.createGain();
    g.gain.value = gain * (0.85 + 0.15 * Math.random());
    src.connect(g).connect(dest);
    src.start(Math.max(ctx.currentTime, when + i * gap));
  });
}
