import type { SwarEvent } from "../types/analysis";

/**
 * Finds the swar that's "sounding" at a given time for practice/highlight
 * purposes. Discrete note events have gaps between them (meend/unvoiced
 * stretches the transcriber didn't discretize), so a strict start<=t<end
 * check goes dark during those gaps and looks broken during playback.
 * Instead this stays "sticky" on the most recent note until the next one
 * begins, which is what a performer actually wants to see while practicing.
 * Returns -1 if `t` is before the first event.
 */
export function findActiveEventIndex(events: SwarEvent[], t: number | null | undefined): number {
  if (t == null || events.length === 0) return -1;
  if (t < events[0].start_time) return -1;
  let idx = -1;
  for (let i = 0; i < events.length; i++) {
    if (events[i].start_time <= t) idx = i;
    else break;
  }
  return idx;
}
