/**
 * A small algorithmic reverb (no impulse-response file needed) plus a
 * warming lowpass, used to make the tanpura drone feel spacious instead of
 * dry/close-mic'd. Pure Web Audio synthesis, same as the rest of riyazAudio.
 */

const irCache = new WeakMap<AudioContext, Map<number, AudioBuffer>>();

function getImpulseResponse(ctx: AudioContext, duration: number): AudioBuffer {
  const key = Math.round(duration * 10);
  let cacheForCtx = irCache.get(ctx);
  if (!cacheForCtx) {
    cacheForCtx = new Map();
    irCache.set(ctx, cacheForCtx);
  }
  let ir = cacheForCtx.get(key);
  if (ir) return ir;

  const length = Math.floor(ctx.sampleRate * duration);
  ir = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = ir.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // exponentially decaying noise, slightly different per channel for width
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.6);
    }
  }
  cacheForCtx.set(key, ir);
  return ir;
}

/** A true peak limiter (high threshold, fast release) — catches occasional
 * peaks without riding gain on sustained material, which would otherwise
 * flatten any volume change applied upstream of it. Shared by every chain
 * here, and also used as a final safety stage after a post-limiter volume
 * control that's allowed to go above unity. */
export function createPeakLimiter(ctx: AudioContext, destination: AudioNode): DynamicsCompressorNode {
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -1;
  limiter.knee.value = 1;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.05;
  limiter.connect(destination);
  return limiter;
}

export interface AmbientChain {
  input: AudioNode; // connect your source here
  output: AudioNode; // already connected to destination
  bassShelf: BiquadFilterNode; // exposed so bass can be adjusted live while playing
}

export interface AmbienceOptions {
  reverbMix?: number; // 0-1, how much reverb vs. dry signal
  reverbDecaySeconds?: number; // longer = bigger, airier space
  bassBoostDb?: number; // low-shelf boost for more felt weight/bass
  bassBoostFrequency?: number; // where the shelf starts, Hz — kept low/tight
  // so it adds depth without bleeding into low-mids and sounding boxy.
  airBoostDb?: number; // high-shelf boost for brightness/openness
}

/** Builds source -> air (brightness) -> bass shelf -> [dry + reverb] ->
 * limiter -> destination, and returns the input node to connect a source
 * to. No darkening lowpass here — an earlier version ran everything through
 * a 5.2kHz lowpass "for warmth," which just made everything sound dull and
 * closed-in. Brightness now comes from an actual high-shelf boost instead. */
export function createAmbientChain(ctx: AudioContext, destination: AudioNode, options: AmbienceOptions = {}): AmbientChain {
  const { reverbMix = 0.3, reverbDecaySeconds = 2.8, bassBoostDb = 0, bassBoostFrequency = 120, airBoostDb = 3 } = options;

  const air = ctx.createBiquadFilter();
  air.type = "highshelf";
  air.frequency.value = 6500;
  air.gain.value = airBoostDb;

  const bassShelf = ctx.createBiquadFilter();
  bassShelf.type = "lowshelf";
  bassShelf.frequency.value = bassBoostFrequency;
  bassShelf.gain.value = bassBoostDb;

  const dryGain = ctx.createGain();
  dryGain.gain.value = 1 - reverbMix;

  const wetGain = ctx.createGain();
  wetGain.gain.value = reverbMix;

  const convolver = ctx.createConvolver();
  convolver.buffer = getImpulseResponse(ctx, reverbDecaySeconds);

  const limiter = createPeakLimiter(ctx, destination);

  air.connect(bassShelf);
  bassShelf.connect(dryGain).connect(limiter);
  bassShelf.connect(convolver).connect(wetGain).connect(limiter);

  return { input: air, output: destination, bassShelf };
}

/** A lightweight brightness+limiter chain (no reverb/bass) for percussive
 * material like tabla strokes — opens up the top end and gives a safety
 * limiter so headroom can be pushed without clipping. */
export function createClarityChain(ctx: AudioContext, destination: AudioNode, airBoostDb = 4): AmbientChain {
  const air = ctx.createBiquadFilter();
  air.type = "highshelf";
  air.frequency.value = 5500;
  air.gain.value = airBoostDb;

  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 3000;
  presence.Q.value = 0.8;
  presence.gain.value = 2;

  const limiter = createPeakLimiter(ctx, destination);

  air.connect(presence).connect(limiter);

  return { input: air, output: destination, bassShelf: air };
}

const fadedBuffers = new WeakSet<AudioBuffer>();

/** Applies a short linear fade in/out directly to a buffer's samples, so a
 * looped clip doesn't click or pop at the seam. Mutates in place; safe to
 * call repeatedly on the same (cached) buffer — only fades once. */
export function applyLoopFade(buffer: AudioBuffer, fadeSeconds = 0.08): void {
  if (fadedBuffers.has(buffer)) return;
  fadedBuffers.add(buffer);
  const fadeSamples = Math.min(Math.floor(buffer.sampleRate * fadeSeconds), Math.floor(buffer.length / 2));
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < fadeSamples; i++) {
      const g = i / fadeSamples;
      data[i] *= g;
      data[data.length - 1 - i] *= g;
    }
  }
}
