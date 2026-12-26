/**
 * The one audio engine every tool shares.
 *
 *   tanpura ─┐
 *   rhythm  ─┼─► master ─► limiter ─► speakers
 *   melody  ─┘
 *   tanpura ───► droneTap (so mic tools can tell the drone from the voice)
 *
 * One AudioContext means one clock: taal, tanpura and later the phrase
 * player all schedule against `ctx.currentTime`, so they stay in sync.
 */

export type BusName = "drone" | "rhythm" | "melody";

class AudioEngine {
  private _ctx: AudioContext | null = null;
  private buses = new Map<BusName, GainNode>();
  private master!: GainNode;
  private _droneTap!: AnalyserNode;
  private samples = new Map<string, Promise<AudioBuffer>>();

  get ctx(): AudioContext {
    if (!this._ctx) this.init();
    if (this._ctx!.state === "suspended") void this._ctx!.resume();
    return this._ctx!;
  }

  private init() {
    const ctx = new AudioContext({ latencyHint: "interactive" });
    this._ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    this.master = ctx.createGain();
    this.master.connect(limiter).connect(ctx.destination);
    for (const name of ["drone", "rhythm", "melody"] as BusName[]) {
      const g = ctx.createGain();
      g.connect(this.master);
      this.buses.set(name, g);
    }
    this._droneTap = ctx.createAnalyser();
    this._droneTap.fftSize = 2048;
    const silent = ctx.createGain();
    silent.gain.value = 0;
    this._droneTap.connect(silent).connect(ctx.destination);
    this.buses.get("drone")!.connect(this._droneTap);
  }

  bus(name: BusName): GainNode {
    void this.ctx;
    return this.buses.get(name)!;
  }

  get droneTap(): AnalyserNode {
    void this.ctx;
    return this._droneTap;
  }

  setBusLevel(name: BusName, level: number) {
    this.bus(name).gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
  }

  /** Fetch + decode once, cached for the session. */
  load(url: string): Promise<AudioBuffer> {
    let p = this.samples.get(url);
    if (!p) {
      p = fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`Missing sample ${url}`);
          return r.arrayBuffer();
        })
        .then((b) => this.ctx.decodeAudioData(b));
      p.catch(() => this.samples.delete(url));
      this.samples.set(url, p);
    }
    return p;
  }

  /** One-shot sample at an exact clock time. */
  play(buffer: AudioBuffer, when: number, dest: AudioNode, gain = 1, rate = 1) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(dest);
    src.start(when);
    return src;
  }
}

export const audio = new AudioEngine();

/** Paths to bundled samples (relative, so they work under app:// and in dev). */
export const sampleUrl = (path: string) => `./samples/${path}`;
