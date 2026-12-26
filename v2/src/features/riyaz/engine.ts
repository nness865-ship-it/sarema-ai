/**
 * The Riyaz sequencer: one clock drives the harmonium line, the tabla theka
 * and the swarmandal, in slots of (60 / bpm / laya) seconds.
 *
 * For each line it plays a "call" (the harmonium sings the line) and, in
 * Hear-then-sing mode, a "response" of the same length where only the
 * tanpura and tabla keep going while you sing it back.
 */
import { audio } from "@/core/audio/engine";
import { accentGain, type Taal } from "@/core/music/taal";
import type { Token } from "@/core/music/exercises";
import { taalEngine } from "@/features/taal/taalEngine";
import { hzToMidi, playHarmonium, preloadHarmonium } from "@/features/harmonium/voice";
import { strum } from "./swarmandal";

export type Mode = "call" | "along" | "alone";
export type Phase = "call" | "response" | "along" | "alone" | "wait";

export interface Mix {
  string: number; // 0..10
  tabla: number;
  swarmandal: number;
  tanpura: number;
}

export interface EngineConfig {
  saHz: number;
  bpm: number;
  laya: number;
  taal: Taal;
  mode: Mode;
  onSam: boolean;
  lines: Token[][];
  /** notes of the raga, for tuning the swarmandal */
  ragaNotes: number[];
  mix: Mix;
  loopLine: boolean;
  /** keep going after the last line (repeat / next exercise) */
  continuous: boolean;
}

/** One sounding slot, kept so the mic grader knows what was expected when. */
export interface SlotRecord {
  time: number;
  dur: number;
  line: number;
  phase: Phase;
  /** index into the line, or -1 for a waiting slot */
  idx: number;
  /** matra (1-based) this slot falls in */
  matra: number;
}

export interface Tick extends SlotRecord {
  beat: number;
  lineStartMatra: number;
}

const level = (v: number) => Math.pow(v / 10, 1.6);

class RiyazEngine {
  cfg: EngineConfig | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private next = 0;
  private slot = 0; // global slot counter (for beats / matras)
  private line = 0;
  private phase: Phase = "call";
  private pos = 0; // slot within the current phase
  private lineStartMatra = 1;
  /** what a "wait for sam" leads into */
  private afterWait: Phase = "call";
  private jump: number | null = null;
  private uiTimers = new Set<ReturnType<typeof setTimeout>>();
  history: SlotRecord[] = [];
  onTick: ((t: Tick) => void) | null = null;
  onEnd: (() => void) | null = null;
  /** called at the end of the last line when continuous: may swap lines / tempo */
  onWrap: (() => void) | null = null;

  get running() {
    return this.timer !== null;
  }

  async start(cfg: EngineConfig, fromLine = 0) {
    this.stop();
    this.cfg = cfg;
    const base = hzToMidi(cfg.saHz);
    const all = cfg.lines.flat().filter((t): t is number => t !== null);
    await Promise.all([taalEngine.preload(), preloadHarmonium(all.map((n) => base + n))]);
    this.slot = 0;
    this.line = Math.min(fromLine, cfg.lines.length - 1);
    this.beginLine();
    this.history = [];
    this.next = audio.ctx.currentTime + 0.12;
    this.timer = setInterval(() => this.pump(), 25);
    this.pump();
  }

  update(patch: Partial<EngineConfig>) {
    if (this.cfg) this.cfg = { ...this.cfg, ...patch };
  }

  /** Go to a line at the next slot (Again / Next / clicking a line). */
  goTo(line: number) {
    if (!this.cfg) return;
    this.jump = Math.max(0, Math.min(this.cfg.lines.length - 1, line));
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.uiTimers.forEach(clearTimeout);
    this.uiTimers.clear();
  }

  private slotDur() {
    return 60 / this.cfg!.bpm / this.cfg!.laya;
  }

  private beginLine() {
    const c = this.cfg!;
    this.pos = 0;
    this.phase = c.mode === "call" ? "call" : c.mode;
    // On sam: wait for the cycle to come round before a new line starts.
    const slotsPerCycle = c.taal.matras * c.laya;
    this.afterWait = this.phase;
    if (c.onSam && this.slot % slotsPerCycle !== 0) this.phase = "wait";
    this.lineStartMatra = this.phase === "wait" ? 1 : (Math.floor(this.slot / c.laya) % c.taal.matras) + 1;
  }

  /** Length of the current line in slots, padded to whole beats. */
  private lineSlots() {
    const c = this.cfg!;
    const len = c.lines[this.line].length;
    return Math.ceil(len / c.laya) * c.laya;
  }

  private advance() {
    const c = this.cfg!;
    if (this.jump !== null) {
      this.line = this.jump;
      this.jump = null;
      this.beginLine();
      return;
    }
    this.pos++;
    if (this.phase === "wait") {
      if (this.slot % (c.taal.matras * c.laya) === 0) {
        this.phase = this.afterWait;
        this.pos = 0;
        this.lineStartMatra = 1;
      }
      return;
    }
    if (this.pos < this.lineSlots()) return;
    if (this.phase === "call") {
      this.pos = 0;
      // Tihais and other sam-bound lines: your turn starts on sam too.
      if (c.onSam && this.slot % (c.taal.matras * c.laya) !== 0) {
        this.phase = "wait";
        this.afterWait = "response";
      } else this.phase = "response";
      return;
    }
    // line finished
    if (!c.loopLine) this.line++;
    if (this.line >= c.lines.length) {
      this.line = 0;
      if (c.continuous) {
        this.onWrap?.();
        this.beginLine();
        return;
      }
      this.finish();
      return;
    }
    this.beginLine();
  }

  private finish() {
    const end = this.next;
    this.stop();
    const t = setTimeout(() => this.onEnd?.(), Math.max(0, (end - audio.ctx.currentTime) * 1000));
    this.uiTimers.add(t);
  }

  private pump() {
    const c = this.cfg;
    if (!c || !this.timer) return;
    const ctx = audio.ctx;
    const horizon = ctx.currentTime + 0.15;
    while (this.next < horizon && this.timer) {
      const dur = this.slotDur();
      const time = this.next;
      const beatSlot = this.slot % c.laya === 0;
      const beat = Math.floor(this.slot / c.laya);
      const matra = (beat % c.taal.matras) + 1;

      // Rhythm and swarmandal ride on the beat.
      if (beatSlot && c.mix.tabla > 0) taalEngine.matraStrokes(c.taal, matra, time, dur * c.laya, 0.95 * level(c.mix.tabla) * accentGain(c.taal, matra));
      if (beatSlot && matra === 1 && c.mix.swarmandal > 0) {
        const freqs = c.ragaNotes.filter((n) => n >= 0 && n <= 12).map((n) => c.saHz * Math.pow(2, n / 12));
        strum(freqs, time, 0.22 * level(c.mix.swarmandal), audio.bus("melody"));
      }

      // Melody.
      const line = c.lines[this.line];
      const idx = this.phase === "wait" ? -1 : this.pos < line.length ? this.pos : -1;
      const tok = idx >= 0 ? line[idx] : null;
      const sounding = this.phase === "call" || this.phase === "along";
      if (sounding && typeof tok === "number" && c.mix.string > 0) {
        let holds = 1;
        while (idx + holds < line.length && line[idx + holds] === null) holds++;
        void playHarmonium(hzToMidi(c.saHz) + tok, time, dur * holds * 0.96, 0.55 * level(c.mix.string), audio.bus("melody"));
      }

      const rec: SlotRecord = { time, dur, line: this.line, phase: this.phase, idx, matra };
      this.history.push(rec);
      if (this.history.length > 4000) this.history.splice(0, 1000);
      const tick: Tick = { ...rec, beat, lineStartMatra: this.lineStartMatra };
      const ms = Math.max(0, (time - ctx.currentTime) * 1000);
      const t = setTimeout(() => {
        this.uiTimers.delete(t);
        this.onTick?.(tick);
      }, ms);
      this.uiTimers.add(t);

      this.slot++;
      this.next += dur;
      this.advance();
    }
  }
}

export const riyazEngine = new RiyazEngine();
