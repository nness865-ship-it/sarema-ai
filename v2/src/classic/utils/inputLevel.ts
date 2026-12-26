/**
 * Decides how loud the mic must be before a frame counts as singing, from
 * the room's own background level rather than one fixed number.
 *
 * The old fixed cut-off (RMS 0.01) treated anything quieter as silence. Low
 * notes are naturally softer — less breath pressure, and laptop mics barely
 * pick up their bass — so a singer's mandra notes reached the mic at ~0.012
 * when singing normally and ~0.004 when soft: right at or far under the line,
 * so they were simply never heard. Pitch detection itself doesn't care how
 * loud a note is, only how clean it is; the cut-off only needs to keep
 * background hiss from being read as notes. So it follows the hiss.
 */

/** Frames of history (~8s at 60 frames/s) — long enough to include breaths between phrases. */
const WINDOW = 480;
/** The quietest 5% of recent frames is taken as the background level. */
const FLOOR_PERCENTILE = 0.05;
/** A frame must be this many times the background level to count. */
const ABOVE_FLOOR = 2.2;
/** Never lower than this, even in a dead-silent room (digital silence, a muted mic). */
export const MIN_GATE = 0.0006;
/** Until enough history exists, use a cautious starting background level. */
const START_FLOOR = 0.002;

export class NoiseFloor {
  private history: number[] = [];

  /** Feed one frame's RMS; returns the loudness a frame needs to count as sound now. */
  push(frameRms: number): number {
    this.history.push(frameRms);
    if (this.history.length > WINDOW) this.history.shift();
    return this.gate();
  }

  floor(): number {
    if (this.history.length < 30) return START_FLOOR;
    const sorted = [...this.history].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * FLOOR_PERCENTILE)];
  }

  gate(): number {
    return Math.max(MIN_GATE, this.floor() * ABOVE_FLOOR);
  }
}
