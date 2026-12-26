import { audio } from "./engine";
import { detectPitch, NoiseFloor, rms, type PitchEstimate } from "../music/yin";

/**
 * Listens to the microphone and reports one pitch estimate per animation
 * frame (~60/s). Browser voice processing is off (it pumps level and
 * smears pitch); a 1.5 kHz low-pass removes hiss above the sung harmonics.
 * Returns a stop() that releases the mic.
 */
export async function listen(onFrame: (est: PitchEstimate | null, level: number) => void): Promise<() => void> {
  const ctx = audio.ctx;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const src = ctx.createMediaStreamSource(stream);
  const lp1 = ctx.createBiquadFilter();
  const lp2 = ctx.createBiquadFilter();
  for (const f of [lp1, lp2]) {
    f.type = "lowpass";
    f.frequency.value = 1500;
    f.Q.value = Math.SQRT1_2;
  }
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  src.connect(lp1).connect(lp2).connect(an); // never to speakers
  const buf = new Float32Array(an.fftSize);
  const floor = new NoiseFloor();
  let raf = 0;
  let alive = true;
  const tick = () => {
    if (!alive) return;
    an.getFloatTimeDomainData(buf);
    const level = rms(buf);
    onFrame(detectPitch(buf, ctx.sampleRate, floor.push(level)), level);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    src.disconnect();
    stream.getTracks().forEach((t) => t.stop());
  };
}
