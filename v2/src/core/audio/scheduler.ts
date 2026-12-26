/**
 * Look-ahead scheduler ("A Tale of Two Clocks"): a coarse JS timer wakes
 * every 25 ms and books every event due in the next 120 ms on the audio
 * clock, which is sample-accurate. UI follows via `onTick` callbacks
 * delivered at the moment each event actually sounds.
 */

export interface Beat {
  /** 0-based running index since start */
  index: number;
  /** audio-clock time it sounds */
  time: number;
}

export class BeatScheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  private next = 0;
  private index = 0;
  private uiTimers: ReturnType<typeof setTimeout>[] = [];

  constructor(
    private ctx: AudioContext,
    private interval: () => number,
    private onSchedule: (beat: Beat) => void,
    private onTick?: (beat: Beat) => void,
    private lookahead = 0.12,
  ) {}

  get running() {
    return this.timer !== null;
  }

  start(delay = 0.08) {
    this.stop();
    this.index = 0;
    this.next = this.ctx.currentTime + delay;
    this.timer = setInterval(() => this.pump(), 25);
    this.pump();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.uiTimers.forEach(clearTimeout);
    this.uiTimers = [];
  }

  private pump() {
    const horizon = this.ctx.currentTime + this.lookahead;
    while (this.next < horizon) {
      const beat = { index: this.index, time: this.next };
      this.onSchedule(beat);
      if (this.onTick) {
        const ms = Math.max(0, (beat.time - this.ctx.currentTime) * 1000);
        const t = setTimeout(() => this.onTick?.(beat), ms);
        this.uiTimers.push(t);
        if (this.uiTimers.length > 64) this.uiTimers.splice(0, 32);
      }
      this.index++;
      this.next += this.interval();
    }
  }
}
