/** Shared Web Audio context for the riyaz (practice) tools. */

let ctx: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

let droneTap: AnalyserNode | null = null;

/**
 * A tap on everything the tanpura is playing, so the pitch tools can tell
 * the tanpura apart from the singer when the mic hears both (see
 * utils/droneCanceller). The tanpura connects its output here; the mic
 * tools read it. Kept running through a silent gain so the browser always
 * processes it.
 */
export function getDroneTap(): AnalyserNode {
  const c = getAudioContext();
  if (!droneTap) {
    droneTap = c.createAnalyser();
    droneTap.fftSize = 2048;
    const silent = c.createGain();
    silent.gain.value = 0;
    droneTap.connect(silent).connect(c.destination);
  }
  return droneTap;
}
