import { audio, sampleUrl } from "@/core/audio/engine";
import { BeatScheduler, type Beat } from "@/core/audio/scheduler";
import { accentGain, bolForMatra, matraKind, type Taal } from "@/core/music/taal";
import { BOL_STROKES } from "@/classic/utils/tablaBols";

/** The 12 real tabla stroke recordings (Naad project, MIT). */
const REAL: Record<string, string> = {
  dha: "dha1", dhin: "dhin1", dhit: "dhit1", dhun: "dhun1", ga: "ga1", tin: "tin1",
  ta: "ta2", na: "na1", ge: "ge1", ti: "ti1", ke: "ke1", tun: "tun1",
};
/** Spelling variants that are played as the nearest real stroke. */
const ALIAS: Record<string, string> = {
  dhi: "dhin", di: "dhin", din: "dhin", tu: "tun", te: "ti", ka: "ke", ki: "ke", kat: "ke",
  ra: "ke", re: "ke", ghe: "ge", gha: "ge", gi: "ge",
};

export function strokeFor(bol: string): string {
  const b = bol.toLowerCase();
  return REAL[b] ? b : ALIAS[b] ?? "ta";
}

export type Sound = "tabla" | "click";

export interface TaalParams {
  taal: Taal;
  bpm: number;
  sound: Sound;
  /** subdivisions per matra for the click (1 = matra only) */
  subdivision: number;
}

/**
 * Plays a taal's theka (or accent clicks) on the shared rhythm bus.
 * `onMatra` fires as each matra actually sounds — the UI follows the audio,
 * not the other way round.
 */
class TaalEngine {
  private sched: BeatScheduler | null = null;
  private buffers = new Map<string, AudioBuffer>();
  params: TaalParams | null = null;
  onMatra: ((matra: number, cycle: number) => void) | null = null;

  get playing() {
    return this.sched?.running ?? false;
  }

  async preload() {
    await Promise.all(
      Object.entries(REAL).map(async ([bol, file]) => {
        if (!this.buffers.has(bol)) this.buffers.set(bol, await audio.load(sampleUrl(`tabla/${file}.wav`)));
      }),
    );
  }

  /** One stroke at an exact clock time (used by the Riyaz studio's own sequencer). */
  stroke(bol: string, when: number, gain: number, dest: AudioNode = audio.bus("rhythm")) {
    // Composite bols (tirakita, dhere, kran…) are sequences of the real strokes.
    const parts = (BOL_STROKES as Record<string, { real: string; offsetSeconds: number; gain?: number }[]>)[bol.toLowerCase()];
    if (parts && parts.length > 1) {
      for (const p of parts) {
        const b = this.buffers.get(strokeFor(p.real));
        if (b) audio.play(b, when + p.offsetSeconds, dest, gain * (p.gain ?? 1));
      }
      return;
    }
    const buf = this.buffers.get(strokeFor(bol));
    if (buf) audio.play(buf, when, dest, gain);
  }

  /** All of a matra's strokes, spread evenly across the beat. */
  matraStrokes(taal: Taal, matra: number, when: number, beat: number, gain: number, dest?: AudioNode) {
    const list = taal.strokes?.[matra - 1];
    if (list && list.length) {
      list.forEach((bol, i) => {
        if (bol) this.stroke(bol, when + (i * beat) / list.length, gain * (i === 0 ? 1 : 0.85), dest);
      });
      return;
    }
    this.stroke(bolForMatra(taal, matra), when, gain, dest);
  }

  async start(p: TaalParams) {
    this.params = p;
    await this.preload();
    this.sched?.stop();
    const ctx = audio.ctx;
    this.sched = new BeatScheduler(
      ctx,
      () => 60 / this.params!.bpm / this.params!.subdivision,
      (b) => this.schedule(b),
      (b) => {
        const { taal, subdivision } = this.params!;
        if (b.index % subdivision !== 0) return;
        const n = Math.floor(b.index / subdivision);
        this.onMatra?.((n % taal.matras) + 1, Math.floor(n / taal.matras));
      },
    );
    this.sched.start();
  }

  update(p: Partial<TaalParams>) {
    if (this.params) this.params = { ...this.params, ...p };
  }

  stop() {
    this.sched?.stop();
    this.sched = null;
    this.onMatra?.(0, 0);
  }

  private schedule(b: Beat) {
    const { taal, sound, subdivision } = this.params!;
    const sub = b.index % subdivision;
    const n = Math.floor(b.index / subdivision);
    const matra = (n % taal.matras) + 1;
    const dest = audio.bus("rhythm");

    if (sound === "tabla") {
      if (sub !== 0) return;
      this.matraStrokes(taal, matra, b.time, 60 / this.params!.bpm, 0.9 * accentGain(taal, matra), dest);
      return;
    }
    // click: pitched by role, quieter off-beats
    const ctx = audio.ctx;
    const kind = sub === 0 ? matraKind(taal, matra) : null;
    const freq = matra === 1 && sub === 0 ? 1760 : kind === "khali" ? 660 : kind === "taali" ? 1320 : sub === 0 ? 990 : 880;
    const level = sub === 0 ? (matra === 1 ? 0.5 : 0.32) : 0.12;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(level, b.time);
    g.gain.exponentialRampToValueAtTime(0.0001, b.time + 0.06);
    o.connect(g).connect(dest);
    o.start(b.time);
    o.stop(b.time + 0.08);
  }
}

export const taalEngine = new TaalEngine();
