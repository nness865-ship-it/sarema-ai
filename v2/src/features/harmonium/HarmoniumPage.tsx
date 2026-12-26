import { useCallback, useEffect, useRef, useState } from "react";
import { audio } from "@/core/audio/engine";
import { HARMONIUM_KEY, NOTE_NAMES, SWARAS } from "@/core/music/swar";
import { useSession } from "@/core/session";
import { PageHeader, Panel, Segmented, Slider, cx } from "@/ui/kit";
import { SaPicker } from "@/features/shared/SaPicker";
import { getHarmoniumTone, sampleFor, setHarmoniumTone, startReeds, type HarmoniumTone, type Reeds } from "./voice";

/** Computer keys, piano-style: home row = shuddh-ish, top row = in-between. 0 = Sa. */
const KEYMAP: Record<string, number> = {
  a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11,
  k: 12, o: 13, l: 14, p: 15, ";": 16, "'": 17,
};
const KEY_FOR = Object.fromEntries(Object.entries(KEYMAP).map(([k, v]) => [v, k.toUpperCase()]));

interface Voice { reeds: Reeds | null; released: boolean }

/** Name of each octave relative to your own Sa. */
const SAPTAK: Record<number, string> = { [-3]: "far below your mandra", [-2]: "ati-mandra saptak", [-1]: "mandra saptak", 0: "madhya saptak, your Sa", 1: "taar saptak", 2: "ati-taar saptak", 3: "far above your taar" };

function release(r: Reeds) {
  const t = audio.ctx.currentTime;
  r.env.gain.cancelScheduledValues(t);
  r.env.gain.setValueAtTime(r.env.gain.value, t);
  r.env.gain.linearRampToValueAtTime(0, t + 0.22);
  r.stop(t + 0.3);
}

export default function HarmoniumPage() {
  const [tone, setTone] = useState<HarmoniumTone>(getHarmoniumTone);
  const changeTone = (t: Partial<HarmoniumTone>) => {
    setHarmoniumTone(t);
    setTone(getHarmoniumTone());
  };
  const sa = useSession((s) => s.sa);
  // Which octave (0–7, as in C0…C7) the keyboard's first Sa sits in. Starts at your own Sa's octave.
  const [oct, setOct] = useState(() => Math.min(7, Math.max(0, sa.octave)));
  const shift = oct - sa.octave; // octaves relative to your Sa
  const [volume, setVolume] = useState(0.7);
  const [range, setRange] = useState<"one" | "two">("two");
  const [down, setDown] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const voices = useRef(new Map<number, Voice>());

  const saMidi = (sa.octave + 1) * 12 + NOTE_NAMES.indexOf(sa.note) + sa.cents / 100;
  const count = range === "two" ? 25 : 13;

  // Preload the samples this keyboard will use.
  useEffect(() => {
    setLoading(true);
    const files = new Set<string>();
    for (let i = -12; i < 25; i++) files.add(sampleFor(saMidi + i + shift * 12).file);
    for (let i = -12; i < 25; i++) files.add(sampleFor(saMidi + i - 12 + shift * 12).file);
    Promise.allSettled([...files].map((f) => audio.load(`./samples/${f}`))).finally(() => setLoading(false));
  }, [saMidi, shift]);

  const noteOn = useCallback(async (step: number) => {
    if (voices.current.has(step)) return;
    const v: Voice = { reeds: null, released: false };
    voices.current.set(step, v);
    setDown((d) => new Set(d).add(step));
    try {
      const r = await startReeds(saMidi + step + shift * 12, audio.ctx.currentTime, audio.bus("melody"), true);
      const t = audio.ctx.currentTime;
      r.env.gain.setValueAtTime(0, t);
      r.env.gain.linearRampToValueAtTime(volume * 0.75, t + 0.05);
      v.reeds = r;
      if (v.released) release(r); // let go while loading
    } catch {
      voices.current.delete(step);
    }
  }, [saMidi, shift, volume]);

  const noteOff = useCallback((step: number) => {
    const v = voices.current.get(step);
    if (!v) return;
    voices.current.delete(step);
    v.released = true;
    if (v.reeds) release(v.reeds);
    setDown((d) => { const n = new Set(d); n.delete(step); return n; });
  }, []);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === "z") return setOct((o) => Math.max(0, o - 1));
      if (e.key === "x") return setOct((o) => Math.min(7, o + 1));
      const step = KEYMAP[e.key.toLowerCase()];
      if (step !== undefined) { e.preventDefault(); void noteOn(step); }
    };
    const ku = (e: KeyboardEvent) => {
      const step = KEYMAP[e.key.toLowerCase()];
      if (step !== undefined) noteOff(step);
    };
    const blur = () => [...voices.current.keys()].forEach(noteOff);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
      blur();
    };
  }, [noteOn, noteOff]);

  const steps = Array.from({ length: count }, (_, i) => i);
  const isBlack = (i: number) => [1, 3, 6, 8, 10].includes(((i % 12) + 12) % 12);
  const whites = steps.filter((i) => !isBlack(i));
  const W = 100 / whites.length;

  return (
    <div className="fade-up">
      <PageHeader title="Harmonium">
        <div className="flex items-center gap-3">
          <Segmented value={range} onChange={setRange} options={[{ value: "one", label: "1 saptak" }, { value: "two", label: "2 saptak" }]} />
        </div>
      </PageHeader>

      <Panel className="mb-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-[13px] text-fg-dim">Octave</span>
          <span className="text-[13px]">
            <span className="display text-[22px] text-fg">{sa.note}{oct}</span>
            <span className="ml-2 text-fg-faint">{SAPTAK[Math.max(-3, Math.min(3, shift))]}</span>
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={7}
          step={1}
          value={oct}
          onChange={(e) => setOct(Number(e.target.value))}
          aria-label="Octave"
          className="w-full"
          style={{ ["--fill" as string]: `${(oct / 7) * 100}%` }}
        />
        <div className="mt-2 flex justify-between px-0.5">
          {Array.from({ length: 8 }, (_, o) => (
            <button key={o} onClick={() => setOct(o)} className={cx("w-6 text-center font-mono text-[11px]", o === oct ? "text-saffron" : o === sa.octave ? "text-fg" : "text-fg-faint hover:text-fg")}>
              {o}
            </button>
          ))}
        </div>
      </Panel>

      <Panel>
        <div className="relative h-64 select-none" onPointerLeave={() => [...voices.current.keys()].forEach(noteOff)}>
          {whites.map((i, wi) => {
            const sw = SWARAS[((i % 12) + 12) % 12];
            const on = down.has(i);
            return (
              <button
                key={i}
                onPointerDown={(e) => { (e.target as HTMLElement).releasePointerCapture?.(e.pointerId); void noteOn(i); }}
                onPointerUp={() => noteOff(i)}
                onPointerEnter={(e) => e.buttons === 1 && void noteOn(i)}
                onPointerLeave={() => noteOff(i)}
                className={cx(
                  "absolute bottom-0 top-0 flex flex-col items-center justify-end gap-1 rounded-b-xl border pb-4 transition-colors",
                  on ? "border-saffron/70 bg-[linear-gradient(to_bottom,#2a1a0b,#ff9d3c33)]" : "border-line bg-[linear-gradient(to_bottom,#141414,#0b0b0b)] hover:bg-[linear-gradient(to_bottom,#181818,#101010)]",
                )}
                style={{ left: `${wi * W}%`, width: `calc(${W}% - 4px)` }}
              >
                <span className={cx("display text-[22px]", i % 12 === 0 ? "text-saffron" : "text-fg")}>{sw.label}</span>
                <span className="font-mono text-[10px] text-fg-faint">{KEY_FOR[i] ?? ""}</span>
                {i >= 12 && <span className="absolute top-3 h-1.5 w-1.5 rounded-full bg-fg-faint" />}
              </button>
            );
          })}
          {steps.filter(isBlack).map((i) => {
            const wi = whites.filter((w) => w < i).length;
            const sw = SWARAS[((i % 12) + 12) % 12];
            const on = down.has(i);
            return (
              <button
                key={i}
                onPointerDown={() => void noteOn(i)}
                onPointerUp={() => noteOff(i)}
                onPointerEnter={(e) => e.buttons === 1 && void noteOn(i)}
                onPointerLeave={() => noteOff(i)}
                className={cx(
                  "absolute top-0 z-10 flex h-[58%] flex-col items-center justify-end gap-0.5 rounded-b-lg border pb-2 transition-colors",
                  on ? "border-saffron bg-saffron/40" : "border-line-strong bg-ink-4 hover:bg-[#262626]",
                )}
                style={{ left: `calc(${wi * W}% - ${W * 0.3}%)`, width: `${W * 0.6}%` }}
              >
                <span className="text-[11px] text-fg-dim">{sw.label}</span>
                <span className="font-mono text-[9px] text-fg-faint">{KEY_FOR[i] ?? ""}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-[11px] text-fg-faint">
          <span>
            Sa = {sa.note}{sa.octave + shift} ({HARMONIUM_KEY[sa.note]}) · keys A–; play, W E T Y U O P are komal/tivra · Z / X change octave
          </span>
          {loading && <span>loading reeds…</span>}
        </div>
      </Panel>

      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_2fr]">
        <Panel title="Sound">
          <div className="space-y-5">
            <div>
              <p className="mb-2 text-[12px] text-fg-dim">Reeds</p>
              <Segmented
                value={tone.reeds}
                onChange={(reeds) => changeTone({ reeds })}
                options={[{ value: 1, label: "Single" }, { value: 2, label: "Double" }, { value: 3, label: "Full" }]}
              />
              <p className="mt-2 text-[11px] text-fg-faint">{tone.reeds === 1 ? "One reed set: clean and plain." : tone.reeds === 2 ? "Two reed sets a few cents apart: the harmonium shimmer." : "Adds the lower-octave reed for a full, deep sound."}</p>
            </div>
            <Slider label="Volume" value={volume} onChange={setVolume} />
            <Slider label="Room" value={tone.room} onChange={(room) => changeTone({ room })} />
          </div>
        </Panel>
        <Panel title="Sa">
          <SaPicker compact />
        </Panel>
      </div>
    </div>
  );
}
