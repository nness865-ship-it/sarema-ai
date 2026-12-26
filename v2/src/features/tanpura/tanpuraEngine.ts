import { audio, sampleUrl } from "@/core/audio/engine";
import { makeSeamlessLoop, pickRecording, roomImpulse, type SecondString } from "./dsp";
import { noteToHz, type NoteName } from "@/core/music/swar";

export interface TanpuraParams {
  note: NoteName;
  octave: number;
  cents: number;
  second: SecondString;
  /** 0..1 */
  volume: number;
  /** 0..1 steady Sa + Pa/Ma reference tones under the recording */
  guide: number;
  /** 0..1 reverb */
  space: number;
}

/**
 * Plays the real tanpura recording on the shared drone bus, with an
 * optional steady Sa/Pa guide layer and a light room. Retuning swaps the
 * recording with a short crossfade instead of a hard cut.
 */
class TanpuraEngine {
  private voice: { src: AudioBufferSourceNode; out: GainNode; oscs: OscillatorNode[]; guide: GainNode; wet: GainNode; dry: GainNode } | null = null;
  private loops = new Map<string, AudioBuffer>();
  private ir: AudioBuffer | null = null;
  private token = 0;
  params: TanpuraParams | null = null;

  get playing() {
    return this.voice !== null;
  }

  async start(p: TanpuraParams): Promise<void> {
    const my = ++this.token;
    this.params = p;
    const ctx = audio.ctx;
    const rec = pickRecording(p.note, p.octave, p.second, p.cents);
    let loop = this.loops.get(rec.file);
    if (!loop) {
      const raw = await audio.load(sampleUrl(rec.file));
      loop = makeSeamlessLoop(ctx, raw);
      this.loops.set(rec.file, loop);
    }
    if (my !== this.token) return; // superseded while loading
    this.ir ??= roomImpulse(ctx);

    const old = this.voice;
    const now = ctx.currentTime;

    const out = ctx.createGain();
    out.gain.setValueAtTime(0, now);
    out.gain.linearRampToValueAtTime(p.volume, now + (old ? 0.4 : 1.2));
    out.connect(audio.bus("drone"));

    const dry = ctx.createGain();
    const wet = ctx.createGain();
    const verb = ctx.createConvolver();
    verb.buffer = this.ir;
    dry.connect(out);
    verb.connect(wet).connect(out);
    dry.gain.value = 1;
    wet.gain.value = p.space * 0.6;

    const src = ctx.createBufferSource();
    src.buffer = loop;
    src.loop = true;
    src.playbackRate.value = rec.rate;
    src.connect(dry);
    src.connect(verb);
    // start at a random point so restarts don't always begin on the same pluck
    src.start(now, Math.random() * loop.duration);

    // Guide tones: madhya Sa and Pa/Ma, gentle low harmonics only.
    const saHz = noteToHz(p.note, p.octave) * Math.pow(2, p.cents / 1200);
    const guide = ctx.createGain();
    guide.gain.value = p.guide * 0.08;
    guide.connect(out);
    const wave = ctx.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, 0.5, 0.15, 0.25]));
    const oscs = [saHz, saHz * (p.second === "Pa" ? 1.5 : 4 / 3)].map((f, i) => {
      const o = ctx.createOscillator();
      o.setPeriodicWave(wave);
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 1 : 0.9;
      o.connect(g).connect(guide);
      o.start(now);
      return o;
    });

    this.voice = { src, out, oscs, guide, wet, dry };
    if (old) this.release(old, 0.4);
  }

  /** Live changes that don't need a new recording. */
  update(p: Partial<TanpuraParams>) {
    if (!this.voice || !this.params) return;
    const t = audio.ctx.currentTime;
    if (p.volume !== undefined) this.voice.out.gain.setTargetAtTime(p.volume, t, 0.05);
    if (p.guide !== undefined) this.voice.guide.gain.setTargetAtTime(p.guide * 0.08, t, 0.08);
    if (p.space !== undefined) this.voice.wet.gain.setTargetAtTime(p.space * 0.6, t, 0.08);
    this.params = { ...this.params, ...p };
  }

  stop() {
    this.token++;
    if (this.voice) this.release(this.voice, 0.8);
    this.voice = null;
  }

  private release(v: NonNullable<TanpuraEngine["voice"]>, seconds: number) {
    const t = audio.ctx.currentTime;
    v.out.gain.cancelScheduledValues(t);
    v.out.gain.setValueAtTime(v.out.gain.value, t);
    v.out.gain.linearRampToValueAtTime(0, t + seconds);
    v.src.stop(t + seconds + 0.05);
    v.oscs.forEach((o) => o.stop(t + seconds + 0.05));
    setTimeout(() => v.out.disconnect(), (seconds + 0.2) * 1000);
  }
}

export const tanpura = new TanpuraEngine();
