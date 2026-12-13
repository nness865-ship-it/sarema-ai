import { describe, expect, it } from "vitest";
import { DroneCanceller, fft, pitchFromPower, powerSpectrum } from "../droneCanceller";

const SR = 48000;
const N = 2048;
const SA = 110;

/** A steady harmonic tone (the drone) sampled from absolute sample `start`. */
function tone(hz: number, start: number, amp: number, harmonics = [1, 0.5, 0.3, 0.2]): Float32Array {
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const t = (start + i) / SR;
    out[i] = amp * harmonics.reduce((v, a, h) => v + a * Math.sin(2 * Math.PI * hz * (h + 1) * t), 0);
  }
  return out;
}
const add = (...xs: Float32Array[]) => xs.reduce((a, b) => a.map((v, i) => v + b[i]));
const cents = (hz: number, ref: number) => 1200 * Math.log2(hz / ref);

describe("fft", () => {
  it("round-trips", () => {
    const re = Float64Array.from({ length: 16 }, (_, i) => Math.sin(i) + i / 7);
    const im = new Float64Array(16);
    const orig = re.slice();
    fft(re, im);
    fft(re, im, true);
    orig.forEach((v, i) => expect(re[i]).toBeCloseTo(v, 9));
  });
});

describe("pitchFromPower", () => {
  it.each([82.4, 110, 196, 330])("finds %f Hz within 10 cents", (hz: number) => {
    const est = pitchFromPower(powerSpectrum(tone(hz, 0, 0.3)), SR);
    expect(est).not.toBeNull();
    expect(Math.abs(cents(est!.hz, hz))).toBeLessThan(10);
  });
});

describe("DroneCanceller", () => {
  const hop = 800;
  /** Tanpura = Sa + Pa tones; the mic hears it at `bleed` × the voice's level. */
  function run(voiceHz: number | null, bleed: number, frames = 140) {
    const dc = new DroneCanceller(SR);
    const results = [];
    for (let f = 0; f < frames; f++) {
      const s = f * hop;
      const ref = add(tone(SA, s, 0.2), tone(SA * 1.5, s, 0.2));
      const singing = voiceHz != null && f >= 40; // quiet for the first frames, like pressing Start
      const voice = singing ? tone(voiceHz!, s, 0.2, [1, 0.6, 0.4, 0.3, 0.2, 0.1]) : new Float32Array(N);
      const mic = add(voice, ref.map((v) => v * bleed));
      if (singing) results.push(dc.process(mic, ref));
      else dc.process(mic, ref);
    }
    return results;
  }
  const hitRate = (rs: ({ hz: number; clarity: number } | null)[], hz: number) =>
    rs.filter((r) => r && r.clarity >= 0.75 && Math.abs(cents(r.hz, hz)) < 50).length / rs.length;

  it("hears a voice on Ga through a tanpura as loud as the voice", () => {
    // Steady tones, tanpura at the same power as the voice at the mic.
    expect(hitRate(run(SA * Math.pow(2, 4 / 12), 0.77), SA * Math.pow(2, 4 / 12))).toBeGreaterThan(0.75);
  });

  it("never passes off the tanpura's Sa or Pa as sung, even when it's louder than the voice", () => {
    const ga = SA * Math.pow(2, 4 / 12);
    const rs = run(ga, 1.6);
    const droneNote = rs.filter((r) => {
      if (!r) return false;
      const c = ((cents(r.hz, SA) % 1200) + 1200) % 1200;
      return Math.min(c, 1200 - c) < 50 || Math.abs(c - 702) < 50;
    });
    expect(droneNote.length).toBe(0);
  });

  it("shows nothing while only a delayed, fading-in tanpura plays", () => {
    // Bluetooth-like: the mic hears the tanpura 200ms (12 frames) late, and the
    // tanpura fades in. (A guard only: steady test tones are easy. The failure
    // this fixed showed with a real tanpura recording through a speaker/room
    // model, where the tanpura's Sa was shown as sung up to 57% of the time.)
    const dc = new DroneCanceller(SR);
    const lag = 12;
    let shown = 0;
    for (let f = 0; f < 400; f++) {
      const fade = (k: number) => Math.min(1, Math.max(0, k / 30));
      const at = (k: number) => add(tone(SA, k * hop, 0.2 * fade(k)), tone(SA * 1.5, k * hop, 0.2 * fade(k)));
      const pluck = (k: number) => 1 + 0.8 * Math.max(0, Math.cos((2 * Math.PI * k) / 40)) ** 8; // plucks every 40 frames
      const ref = at(f).map((v) => v * pluck(f));
      const mic = f >= lag ? at(f - lag).map((v) => v * 0.8 * pluck(f - lag)) : new Float32Array(N);
      if (dc.process(mic, ref) && f > 60) shown++;
    }
    expect(shown).toBe(0);
  });

  it("hears a voice through headphones: tanpura playing, but none of it at the mic", () => {
    const dc = new DroneCanceller(SR);
    let hits = 0;
    for (let f = 0; f < 100; f++) {
      const s = f * hop;
      const ref = add(tone(SA, s, 0.2), tone(SA * 1.5, s, 0.2));
      const mic = f >= 30 ? tone(SA * 0.75, s, 0.05, [1, 0.6, 0.4, 0.3]) : new Float32Array(N); // quiet low mandra Pa
      const r = dc.process(mic, ref);
      if (f >= 30 && r && r.clarity >= 0.75 && Math.abs(cents(r.hz, SA * 0.75)) < 50) hits++;
    }
    expect(hits / 70).toBeGreaterThan(0.9);
  });

  it("hears a voice singing Pa on top of the tanpura's own Pa", () => {
    expect(hitRate(run(SA * 1.5, 1.0), SA * 1.5)).toBeGreaterThan(0.8);
  });

  it("changes nothing when no tanpura is playing", () => {
    const dc = new DroneCanceller(SR);
    const est = dc.process(tone(220, 0, 0.3), new Float32Array(N));
    expect(est).not.toBeNull();
    expect(Math.abs(cents(est!.hz, 220))).toBeLessThan(5);
  });
});
