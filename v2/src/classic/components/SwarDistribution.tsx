import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

interface Props {
  distribution: Record<string, number>;
}

export default function SwarDistribution({ distribution }: Props) {
  const data = Object.entries(distribution).map(([swar, seconds]) => ({ swar, seconds }));

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
      <h3 className="text-sm font-medium text-[var(--sarema-ivory-dim)] mb-2">Swar Distribution</h3>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data} margin={{ top: 5, right: 10, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#2a2619" strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="swar" stroke="#a89f8c" tick={{ fontSize: 10 }} interval={0} angle={-25} textAnchor="end" height={55} />
          <YAxis stroke="#a89f8c" tick={{ fontSize: 11 }} label={{ value: "seconds sounded", angle: -90, position: "insideLeft", fill: "#a89f8c", fontSize: 11 }} />
          <Tooltip contentStyle={{ background: "#1d1a14", border: "1px solid #35301f", fontSize: 12 }} />
          <Bar dataKey="seconds" fill="#c9a24b" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
