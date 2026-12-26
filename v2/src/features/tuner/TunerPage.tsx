import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { listen } from "@/core/audio/mic";
import { ON_SUR_CENTS, SWARAS, hzToNote, median, swarFromHz, type SwarReading } from "@/core/music/swar";
import { saHz, useSession } from "@/core/session";
import { Button, PageHeader, Panel, Stat, cx } from "@/ui/kit";
import { SaPicker } from "@/features/shared/SaPicker";
import { useTanpura } from "@/features/tanpura/store";

const WINDOW_S = 8;
const RANGE = { lo: -800, hi: 1400 }; // mandra Ma … taar Re, in cents from Sa

interface Point { t: number; c: number | null }

/** Swar with Bhatkhande saptak dots: below for mandra, above for taar. */
function SwarGlyph({ r }: { r: SwarReading | null }) {
  if (!r) return <span className="display text-[120px] leading-none text-fg-faint/40">—</span>;
  const s = SWARAS[r.index];
  const dots = Math.abs(r.octave);
  const dotRow = (
    <div className="flex h-3 justify-center gap-1.5">
      {Array.from({ length: dots }, (_, i) => <span key={i} className="h-2 w-2 rounded-full bg-fg" />)}
    </div>
  );
  return (
    <div className="flex flex-col items-center">
      {r.octave > 0 ? dotRow : <div className="h-3" />}
      <span className="display text-[120px] leading-[0.95] text-fg">
        {s.label.replace("'", "")}
        {s.short === "M" && <sup className="ml-1 text-[40px] text-fg-dim">tivra</sup>}
      </span>
      {r.octave < 0 ? dotRow : <div className="h-3" />}
    </div>
  );
}

function CentsMeter({ cents }: { cents: number | null }) {
  const pos = cents === null ? 50 : 50 + Math.max(-50, Math.min(50, cents));
  const sur = cents !== null && Math.abs(cents) <= ON_SUR_CENTS;
  return (
    <div className="w-full max-w-md">
      <div className="relative h-10">
        <div className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
        <div className="absolute top-1/2 h-4 -translate-y-1/2 rounded bg-sur/10" style={{ left: `${50 - ON_SUR_CENTS}%`, width: `${ON_SUR_CENTS * 2}%` }} />
        {[-50, -25, 0, 25, 50].map((v) => (
          <div key={v} className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-fg-faint" style={{ left: `${50 + v}%` }} />
        ))}
        <div
          className={cx(
            "absolute top-1/2 h-8 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-[left] duration-75",
            cents === null ? "bg-fg-faint/30" : sur ? "bg-sur shadow-[0_0_16px_rgb(126_224_168/0.8)]" : "bg-besur shadow-[0_0_16px_rgb(255_107_107/0.6)]",
          )}
          style={{ left: `${pos}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-fg-faint">
        <span>−50¢ flat</span>
        <span>sharp +50¢</span>
      </div>
    </div>
  );
}

function Trace({ points, saCents }: { points: React.RefObject<Point[]>; saCents: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    let raf = 0;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const y = (c: number) => h - ((c - RANGE.lo) / (RANGE.hi - RANGE.lo)) * h;
      const left = 36;
      // swar grid
      g.font = "10px 'JetBrains Mono Variable', monospace";
      for (let c = Math.ceil(RANGE.lo / 100) * 100; c <= RANGE.hi; c += 100) {
        const idx = ((c / 100) % 12 + 12) % 12;
        const sw = SWARAS[idx];
        const shuddh = sw.short === sw.short.toUpperCase() && sw.short !== "M";
        const isSa = idx === 0;
        g.strokeStyle = isSa ? "rgba(255,157,60,0.35)" : shuddh ? "rgba(255,255,255,0.09)" : "rgba(255,255,255,0.035)";
        g.lineWidth = isSa ? 1 : 0.5;
        g.beginPath();
        g.moveTo(left, y(c));
        g.lineTo(w, y(c));
        g.stroke();
        if (shuddh) {
          g.fillStyle = isSa ? "rgba(255,157,60,0.8)" : "rgba(255,255,255,0.35)";
          const oct = Math.floor(c / 1200);
          g.fillText(sw.label, 6, y(c) + 3);
          if (oct !== 0) {
            const tw = g.measureText(sw.label).width;
            g.beginPath();
            g.arc(6 + tw / 2, oct < 0 ? y(c) + 7 : y(c) - 9, 1.3, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
      // trace
      const now = performance.now() / 1000;
      const pts = points.current!;
      g.lineWidth = 2;
      g.lineCap = "round";
      let prev: { x: number; y: number } | null = null;
      for (const p of pts) {
        const x = left + (1 - (now - p.t) / WINDOW_S) * (w - left);
        if (p.c === null || x < left) { prev = null; continue; }
        const c = p.c - saCents;
        const off = Math.abs(c - Math.round(c / 100) * 100);
        g.strokeStyle = off <= ON_SUR_CENTS ? "rgba(126,224,168,0.95)" : off <= 30 ? "rgba(255,255,255,0.8)" : "rgba(255,107,107,0.9)";
        const pt = { x, y: y(c) };
        if (prev && Math.abs(prev.y - pt.y) < h * 0.2) {
          g.beginPath();
          g.moveTo(prev.x, prev.y);
          g.lineTo(pt.x, pt.y);
          g.stroke();
        }
        prev = pt;
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [points, saCents]);
  return <canvas ref={ref} className="h-full w-full" />;
}

export default function TunerPage() {
  const sa = useSession((s) => s.sa);
  const tanpuraOn = useTanpura((s) => s.playing);
  const [on, setOn] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reading, setReading] = useState<{ r: SwarReading; hz: number } | null>(null);
  const points = useRef<Point[]>([]);
  const recent = useRef<number[]>([]);
  const stopRef = useRef<(() => void) | null>(null);
  const sHz = saHz(sa);
  const saRef = useRef(sHz);
  saRef.current = sHz;

  useEffect(() => () => stopRef.current?.(), []);

  const toggle = async () => {
    if (on) {
      stopRef.current?.();
      stopRef.current = null;
      setOn(false);
      setReading(null);
      return;
    }
    setErr(null);
    try {
      let lastUi = 0;
      stopRef.current = await listen((est) => {
        const t = performance.now() / 1000;
        if (est && est.clarity > 0.75) {
          recent.current = [...recent.current.slice(-4), est.hz];
          const hz = median(recent.current);
          // store absolute cents vs a fixed ref so changing Sa re-maps the trace
          points.current.push({ t, c: 1200 * Math.log2(hz / 55) });
          if (t - lastUi > 0.06) {
            lastUi = t;
            setReading({ r: swarFromHz(hz, saRef.current), hz });
          }
        } else {
          recent.current = [];
          points.current.push({ t, c: null });
        }
        while (points.current.length && t - points.current[0].t > WINDOW_S + 0.5) points.current.shift();
      });
      setOn(true);
    } catch {
      setErr("Microphone access was blocked. Allow it in System Settings → Privacy & Security → Microphone.");
    }
  };

  const western = reading ? hzToNote(reading.hz) : null;

  return (
    <div className="fade-up">
      <PageHeader title="Tuner">
        <Button variant={on ? "accent" : "primary"} onClick={() => void toggle()}>
          {on ? <MicOff size={15} /> : <Mic size={15} />} {on ? "Stop listening" : "Start listening"}
        </Button>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
        <Panel>
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-6">
            <SwarGlyph r={on ? reading?.r ?? null : null} />
            <CentsMeter cents={on && reading ? reading.r.cents : null} />
            <div className="grid w-full grid-cols-3 gap-4 border-t border-line pt-5 text-center">
              <Stat label="Off by" value={reading && on ? `${reading.r.cents > 0 ? "+" : ""}${reading.r.cents.toFixed(0)}¢` : "—"} />
              <Stat label="Frequency" value={reading && on ? `${reading.hz.toFixed(1)} Hz` : "—"} />
              <Stat label="Western" value={western && on ? `${western.note}${western.octave}` : "—"} />
            </div>
          </div>
        </Panel>
        <Panel title={`Pitch trace · Sa = ${sa.note}${sa.octave}`} aside={<span className="text-[11px] text-fg-faint">green = within {ON_SUR_CENTS}¢</span>}>
          <div className="h-[340px]">
            <Trace points={points} saCents={1200 * Math.log2(sHz / 55)} />
          </div>
        </Panel>
      </div>
      {err && <p className="mt-3 text-[12px] text-besur">{err}</p>}
      {on && tanpuraOn && (
        <p className="mt-3 text-[12px] text-fg-faint">
          Tip: with the tanpura on speakers, use headphones so the mic hears only your voice. (Drone cancellation comes with Sur Feedback.)
        </p>
      )}

      <Panel title="Your Sa" className="mt-4">
        <SaPicker compact />
      </Panel>
    </div>
  );
}
