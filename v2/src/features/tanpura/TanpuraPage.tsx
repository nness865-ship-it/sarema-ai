import { useEffect, useRef } from "react";
import { Loader2, Pause, Play } from "lucide-react";
import { HARMONIUM_KEY, NOTE_NAMES } from "@/core/music/swar";
import { saHz, useSession } from "@/core/session";
import { audio } from "@/core/audio/engine";
import { PageHeader, Panel, Segmented, Slider, cx } from "@/ui/kit";
import { SaPicker } from "@/features/shared/SaPicker";
import { useTanpura } from "./store";

/** Four strings drawn from the live drone signal: they shimmer only when it sounds. */
function Strings({ playing }: { playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    const buf = new Float32Array(2048);
    let raf = 0;
    let energy = 0;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      let level = 0;
      if (playing) {
        audio.droneTap.getFloatTimeDomainData(buf);
        for (let i = 0; i < buf.length; i += 8) level += Math.abs(buf[i]);
        level = Math.min(1, (level / (buf.length / 8)) * 14);
      }
      energy += (level - energy) * 0.08;
      const labels = ["Pa", "Sa", "Sa", "Sa"];
      for (let s = 0; s < 4; s++) {
        const y = h * (0.2 + s * 0.2);
        const amp = energy * (s === 3 ? 7 : 5) * (0.6 + 0.4 * Math.sin(performance.now() / (900 + s * 170)));
        const grad = g.createLinearGradient(0, 0, w, 0);
        const a = 0.18 + energy * 0.7;
        grad.addColorStop(0, `rgba(255,255,255,0)`);
        grad.addColorStop(0.15, `rgba(255,${s === 0 ? 196 : 230},${s === 0 ? 136 : 220},${a})`);
        grad.addColorStop(0.85, `rgba(255,${s === 0 ? 196 : 230},${s === 0 ? 136 : 220},${a})`);
        grad.addColorStop(1, `rgba(255,255,255,0)`);
        g.strokeStyle = grad;
        g.lineWidth = s === 3 ? 1.6 : 1.1;
        g.beginPath();
        for (let x = 0; x <= w; x += 4) {
          const env = Math.sin((x / w) * Math.PI);
          const t = performance.now() / 1000;
          const dy = amp * env * (Math.sin(x * 0.05 + t * (11 + s * 3)) * 0.6 + (playing ? buf[(x * 3 + s * 300) % 2048] * 18 : 0));
          x === 0 ? g.moveTo(x, y + dy) : g.lineTo(x, y + dy);
        }
        g.stroke();
        g.fillStyle = "rgba(255,255,255,0.25)";
        g.font = "10px 'JetBrains Mono Variable', monospace";
        g.fillText(labels[s], 4, y - 6);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  return <canvas ref={ref} className="h-full w-full" />;
}

export default function TanpuraPage() {
  const sa = useSession((s) => s.sa);
  const t = useTanpura();
  const hz = saHz(sa);
  const paIdx = (NOTE_NAMES.indexOf(sa.note) + (t.second === "Pa" ? 7 : 5)) % 12;

  return (
    <div className="fade-up">
      <PageHeader title={<>Tanpura</>} />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel className="overflow-hidden">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-[11px] uppercase tracking-[0.16em] text-fg-faint">Sa</div>
              <div className="display mt-1 text-[88px] leading-[0.9] text-fg">
                {sa.note}
                <span className="text-fg-faint">{sa.octave}</span>
              </div>
              <div className="mt-3 font-mono text-[12px] text-fg-dim">
                {HARMONIUM_KEY[sa.note]} · {hz.toFixed(2)} Hz{sa.cents ? ` · ${sa.cents > 0 ? "+" : ""}${sa.cents}¢` : ""}
              </div>
              <div className="mt-1 font-mono text-[12px] text-fg-faint">
                {t.second} = {NOTE_NAMES[paIdx]}
              </div>
            </div>
            <button
              onClick={() => void t.toggle()}
              aria-label={t.playing ? "Stop tanpura" : "Play tanpura"}
              className={cx(
                "relative grid h-24 w-24 place-items-center rounded-full border transition-all duration-300",
                t.playing
                  ? "border-saffron/50 bg-saffron/10 text-saffron shadow-[0_0_60px_-10px_rgb(255_157_60/0.7)]"
                  : "border-line-strong bg-ink-2 text-fg hover:border-fg/40",
              )}
            >
              {t.playing && <span className="breathe absolute inset-0 rounded-full border border-saffron/30" />}
              {t.loading ? <Loader2 className="animate-spin" size={28} /> : t.playing ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
            </button>
          </div>
          <div className="mt-6 h-44 -mx-5">
            <Strings playing={t.playing} />
          </div>
          {t.error && <p className="mt-2 text-[12px] text-besur">{t.error}</p>}
        </Panel>

        <Panel title="Sound">
          <div className="space-y-5">
            <div>
              <div className="mb-1.5 text-[12px] text-fg-dim">First string</div>
              <Segmented
                value={t.second}
                onChange={(second) => t.set({ second })}
                options={[
                  { value: "Pa", label: "Pa — most ragas" },
                  { value: "Ma", label: "Ma — no Pa ragas" },
                ]}
              />
            </div>
            <Slider label="Volume" value={t.volume} onChange={(volume) => t.set({ volume })} />
            <Slider label="Guide tones (steady Sa + Pa)" value={t.guide} onChange={(guide) => t.set({ guide })} />
            <Slider label="Room" value={t.space} onChange={(space) => t.set({ space })} />
            <p className="text-[11px] leading-relaxed text-fg-faint">
              Real tanpura recordings, shifted from the nearest recorded key so the plucks stay natural. The drone keeps playing while you move between screens.
            </p>
          </div>
        </Panel>
      </div>

      <Panel title="Key" className="mt-4">
        <SaPicker />
      </Panel>
    </div>
  );
}
