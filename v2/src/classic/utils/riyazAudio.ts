/**
 * v1 tools now share the v2 audio engine: one AudioContext (one clock) and
 * the drone tap that the v2 tanpura feeds, so the drone canceller in Sur
 * Feedback hears exactly what the tanpura plays.
 */
import { audio } from "@/core/audio/engine";

export function getAudioContext(): AudioContext {
  return audio.ctx;
}

export function getDroneTap(): AnalyserNode {
  return audio.droneTap;
}
