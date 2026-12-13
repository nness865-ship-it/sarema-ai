import { getAudioContext, getDroneTap } from "./riyazAudio";
import { rms, type PitchEstimate } from "./livePitch";
import { DroneCanceller } from "./droneCanceller";
import { NoiseFloor } from "./inputLevel";

/** Analysis window: ~43ms at 48kHz — long enough for low male voices (YIN needs two periods). */
const FFT_SIZE = 2048;
/** Above this, the mic is mostly hiss as far as pitch is concerned. */
const HISS_CUTOFF_HZ = 1500;

/**
 * Listens to the microphone and calls `onFrame` once per animation frame
 * (~60/s) with that frame's pitch estimate (null = no clear pitch).
 * Shared by Live Sur Feedback and the Tuner so both hear the voice the same
 * way. While the tanpura plays, its own output is used to tell it apart from
 * the voice (utils/droneCanceller). Resolves to a function that stops
 * listening and releases the mic.
 */
export async function startMicPitch(onFrame: (est: PitchEstimate | null, tMs: number) => void): Promise<() => void> {
  const ctx = getAudioContext();
  // All of the browser's voice processing off. Auto-gain and noise
  // suppression pump the level and smear pitch, and echo cancellation, faced
  // with a tanpura that never stops, can turn the singer down along with it.
  // The tanpura is taken out here instead, knowing exactly what it plays.
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = FFT_SIZE;
  // Cut the mic's hiss above 1.5kHz before listening for pitch: hiss spreads
  // across the whole spectrum, the harmonics that carry a sung pitch sit low.
  // Soft low notes (mandra Pa and below, barely above the hiss on a laptop mic)
  // went from mostly lost to ~97% heard in simulation; high notes still pass.
  const lowpassA = ctx.createBiquadFilter();
  const lowpassB = ctx.createBiquadFilter();
  for (const f of [lowpassA, lowpassB]) {
    f.type = "lowpass";
    f.frequency.value = HISS_CUTOFF_HZ;
    f.Q.value = Math.SQRT1_2;
  }
  source.connect(lowpassA).connect(lowpassB).connect(analyser); // never to the speakers — no feedback
  const buf = new Float32Array(FFT_SIZE);
  const tap = getDroneTap();
  const refBuf = new Float32Array(tap.fftSize);
  const canceller = new DroneCanceller(ctx.sampleRate);
  // How loud is "sound" in this room: soft low notes count, background hiss doesn't.
  const level = new NoiseFloor();
  let raf: number | null = null;
  let running = true;
  const tick = (now: number) => {
    if (!running) return;
    analyser.getFloatTimeDomainData(buf);
    tap.getFloatTimeDomainData(refBuf); // silence when no tanpura is playing
    onFrame(canceller.process(buf, refBuf, level.push(rms(buf)), now), now);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    running = false;
    if (raf != null) cancelAnimationFrame(raf);
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
  };
}
