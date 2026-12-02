import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ContourPoint } from "../types/analysis";

interface Props {
  contour: ContourPoint[];
  currentTime?: number;
}

// Downsample for render performance on long recordings — contour frames are
// ~12ms apart (hop_length=256 @ 22050Hz), far denser than a chart needs.
function downsample(points: ContourPoint[], maxPoints = 1500): ContourPoint[] {
  if (points.length <= maxPoints) return points;
  const step = Math.ceil(points.length / maxPoints);
  const out: ContourPoint[] = [];
  for (let i = 0; i < points.length; i += step) out.push(points[i]);
  return out;
}

const SWAR_GRID_CENTS = [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200];
const SWAR_LABELS: Record<number, string> = {
  0: "Sa", 200: "Re", 400: "Ga", 500: "Ma", 700: "Pa", 900: "Dha", 1100: "Ni", 1200: "Sa'",
};

export default function PitchContourChart({ contour }: Props) {
  const data = downsample(contour).map((p) => ({ time: Number(p.time.toFixed(2)), cents: p.cents_from_sa }));

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
      <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)] mb-2">Pitch Contour (cents from Sa)</h3>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 5, right: 10, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#2a2619" strokeDasharray="2 4" />
          <XAxis
            dataKey="time"
            stroke="#a89f8c"
            tick={{ fontSize: 11 }}
            label={{ value: "seconds", position: "insideBottom", offset: -2, fill: "#a89f8c", fontSize: 11 }}
          />
          <YAxis
            stroke="#a89f8c"
            tick={{ fontSize: 11 }}
            domain={[-100, 1300]}
            ticks={SWAR_GRID_CENTS}
            tickFormatter={(v) => SWAR_LABELS[v] ?? ""}
            width={40}
          />
          {SWAR_GRID_CENTS.map((c) => (
            <ReferenceLine key={c} y={c} stroke="#35301f" strokeDasharray="1 3" />
          ))}
          <Tooltip
            contentStyle={{ background: "#1d1a14", border: "1px solid #35301f", fontSize: 12 }}
            labelFormatter={(v) => `${v}s`}
            formatter={(v) => [`${Number(v).toFixed(0)} cents`, "pitch"]}
          />
          <Line type="monotone" dataKey="cents" stroke="#e3c878" dot={false} strokeWidth={1.5} isAnimationActive={false} connectNulls={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
