import { useEffect } from "react";
import { Minus, Pause, Play, Plus } from "lucide-react";
import { allTaals, bolForMatra, layaName, matraKind, vibhagMark, vibhagStarts, type Taal } from "@/core/music/taal";
import { Button, PageHeader, Panel, Segmented, Slider, cx } from "@/ui/kit";
import { useTaal } from "./store";

/** The avartan as a circle: sam at the top, vibhag marks on the ring, the sounding matra lit. */
function CycleDial({ taal, matra }: { taal: Taal; matra: number }) {
  const R = 132, C = 160;
  const starts = new Set(vibhagStarts(taal));
  const pos = (m: number, r = R) => {
    const a = ((m - 1) / taal.matras) * Math.PI * 2 - Math.PI / 2;
    return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
  };
  const progress = matra ? (matra - 1) / taal.matras : 0;
  return (
    <svg viewBox="0 0 320 320" className="mx-auto w-full max-w-[340px]">
      <circle cx={C} cy={C} r={R} fill="none" stroke="rgb(255 255 255 / 0.07)" />
      {matra > 0 && (
        <circle
          cx={C} cy={C} r={R} fill="none" stroke="rgb(255 157 60 / 0.45)" strokeWidth={1.5}
          strokeDasharray={`${progress * 2 * Math.PI * R} ${2 * Math.PI * R}`}
          transform={`rotate(-90 ${C} ${C})`}
        />
      )}
      {Array.from({ length: taal.matras }, (_, i) => {
        const m = i + 1;
        const p = pos(m);
        const kind = matraKind(taal, m);
        const active = m === matra;
        const isStart = starts.has(m);
        return (
          <g key={m}>
            {isStart && (() => {
              const q = pos(m, R + 20);
              return (
                <text x={q.x} y={q.y + 4} textAnchor="middle" className="font-mono" fontSize={11}
                  fill={kind === "khali" ? "rgb(255 255 255 / 0.45)" : m === 1 ? "#ff9d3c" : "rgb(255 255 255 / 0.7)"}>
                  {vibhagMark(taal, m)}
                </text>
              );
            })()}
            <circle
              cx={p.x} cy={p.y}
              r={active ? 9 : isStart ? 5 : 3.2}
              fill={active ? (m === 1 ? "#ff9d3c" : "#ededeb") : kind === "khali" ? "transparent" : isStart ? "rgb(255 255 255 / 0.6)" : "rgb(255 255 255 / 0.25)"}
              stroke={kind === "khali" ? "rgb(255 255 255 / 0.5)" : "none"}
              style={{ transition: "r 120ms ease, fill 120ms ease", filter: active ? "drop-shadow(0 0 10px rgb(255 157 60 / 0.8))" : undefined }}
            />
          </g>
        );
      })}
      <text x={C} y={C - 6} textAnchor="middle" fontSize={64} className="display" fill="#ededeb">
        {matra || "·"}
      </text>
      <text x={C} y={C + 26} textAnchor="middle" fontSize={11} fill="rgb(255 255 255 / 0.4)" letterSpacing="0.15em">
        {matra ? bolForMatra(taal, matra).toUpperCase() : `${taal.matras} MATRAS`}
      </text>
    </svg>
  );
}

function ThekaGrid({ taal, matra }: { taal: Taal; matra: number }) {
  let m = 0;
  return (
    <div className="flex flex-wrap gap-y-4">
      {taal.vibhags.map((len, vi) => {
        const start = m + 1;
        m += len;
        return (
          <div key={vi} className={cx("flex flex-col pr-3", vi > 0 && "border-l border-line pl-3")}>
            <div className={cx("mb-1.5 font-mono text-[11px]", start === 1 && matraKind(taal, 1) !== "khali" ? "text-saffron" : "text-fg-faint")}>
              {vibhagMark(taal, start)}
            </div>
            <div className="flex gap-1">
              {Array.from({ length: len }, (_, i) => {
                const n = start + i;
                const on = n === matra;
                return (
                  <div
                    key={n}
                    className={cx(
                      "flex h-14 min-w-14 flex-col items-center justify-center rounded-lg border px-1.5 transition-all duration-100",
                      on ? "border-saffron/60 bg-saffron/15 scale-105" : "border-line bg-ink-2",
                    )}
                  >
                    <span className={cx("text-[14px] font-medium capitalize", on ? "text-fg" : "text-fg-dim")}>{taal.strokes?.[n - 1]?.length && taal.strokes[n - 1].length > 1 ? taal.strokes[n - 1].map((b) => b ?? "–").join(" ") : bolForMatra(taal, n)}</span>
                    <span className="font-mono text-[9px] text-fg-faint">{n}</span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function TaalPage() {
  const s = useTaal();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") { e.preventDefault(); void useTaal.getState().toggle(); }
      if (e.key === "ArrowUp") useTaal.getState().set({ bpm: useTaal.getState().bpm + (e.shiftKey ? 10 : 1) });
      if (e.key === "ArrowDown") useTaal.getState().set({ bpm: useTaal.getState().bpm - (e.shiftKey ? 10 : 1) });
      if (e.key.toLowerCase() === "t") useTaal.getState().tap();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fade-up">
      <PageHeader title="Taal & Tabla">
        <div className="flex flex-wrap gap-1.5">
          {allTaals().map((t) => (
            <button
              key={t.id}
              onClick={() => s.set({ taalId: t.id })}
              className={cx(
                "h-7 rounded-full border px-3 text-[12px] transition-colors",
                t.id === s.taalId ? "border-fg bg-fg text-ink" : "border-line text-fg-dim hover:border-line-strong hover:text-fg",
              )}
            >
              {t.custom && <span className="mr-1 text-saffron">✦</span>}{t.name} <span className="opacity-50">{t.matras}</span>
            </button>
          ))}
        </div>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Panel>
          <CycleDial taal={s.taal} matra={s.matra} />
          <div className="mt-2 flex items-center justify-center gap-3">
            <button
              onClick={() => void s.toggle()}
              aria-label={s.playing ? "Stop" : "Play"}
              className={cx(
                "grid h-14 w-14 place-items-center rounded-full transition-all",
                s.playing ? "bg-saffron text-ink shadow-[0_0_40px_-6px_rgb(255_157_60/0.8)]" : "bg-fg text-ink hover:bg-white",
              )}
            >
              {s.playing ? <Pause size={20} /> : <Play size={20} className="ml-0.5" />}
            </button>
          </div>
          <p className="mt-3 text-center text-[11px] text-fg-faint">Space play · ↑↓ tempo · T tap</p>
        </Panel>

        <div className="space-y-4">
          <Panel title="Laya">
            <div className="flex items-center gap-5">
              <Button variant="ghost" className="h-10 w-10 px-0" onClick={() => s.set({ bpm: s.bpm - 5 })} aria-label="Slower"><Minus size={20} /></Button>
              <div className="text-center">
                <div className="display text-[64px] leading-none tabular-nums">{s.bpm}</div>
                <div className="mt-1 text-[11px] uppercase tracking-[0.16em] text-fg-faint">bpm · {layaName(s.bpm)}</div>
              </div>
              <Button variant="ghost" className="h-10 w-10 px-0" onClick={() => s.set({ bpm: s.bpm + 5 })} aria-label="Faster"><Plus size={20} /></Button>
              <div className="ml-auto flex flex-col items-end gap-2">
                <Button onClick={s.tap}>Tap tempo</Button>
                <span className="font-mono text-[11px] text-fg-faint">avartan {s.playing ? s.cycle + 1 : "—"} · {(s.taal.matras * 60 / s.bpm).toFixed(1)} s</span>
              </div>
            </div>
            <div className="mt-5">
              <Slider label="Tempo" value={s.bpm} min={s.taal.laya.min} max={s.taal.laya.max} step={1} onChange={(bpm) => s.set({ bpm })} format={(v) => `${v}`} />
            </div>
          </Panel>

          <Panel title="Theka" aside={!s.taal.bols && <span className="text-[11px] text-fg-faint">theka not verified yet — playing accents</span>}>
            <ThekaGrid taal={s.taal} matra={s.matra} />
          </Panel>

          <Panel title="Sound">
            <div className="flex flex-wrap items-end gap-6">
              <div>
                <div className="mb-1.5 text-[12px] text-fg-dim">Instrument</div>
                <Segmented value={s.sound} onChange={(sound) => s.set({ sound })} options={[{ value: "tabla", label: "Tabla" }, { value: "click", label: "Click" }]} />
              </div>
              <div className={cx(s.sound !== "click" && "opacity-40 pointer-events-none")}>
                <div className="mb-1.5 text-[12px] text-fg-dim">Subdivide</div>
                <Segmented value={s.subdivision} onChange={(subdivision) => s.set({ subdivision })} options={[1, 2, 3, 4].map((v) => ({ value: v, label: `${v}×` }))} />
              </div>
              <div className="min-w-40 flex-1">
                <Slider label="Volume" value={s.volume} onChange={(volume) => s.set({ volume })} />
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
