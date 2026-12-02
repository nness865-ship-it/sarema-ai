import { useMemo, useState } from "react";
import { Download, Search, Trash2 } from "lucide-react";
import { loadPhrases, deletePhrase } from "../utils/phraseLibrary";
import { loadTaans, deleteTaan } from "../utils/taanLibrary";
import { loadAlankars, deleteAlankar } from "../utils/alankarLibrary";
import { loadCompositions, deleteComposition } from "../utils/bolCompositionLibrary";
import { loadBandishes, deleteBandish } from "../utils/bandishLibrary";
import { loadRepertoire, deleteRepertoireItem } from "../utils/repertoire";
import { loadReflections, deleteReflection } from "../utils/reflections";

type Kind = "phrase" | "taan" | "alankar" | "bol composition" | "bandish" | "repertoire item" | "reflection";

interface LibraryRow {
  id: string;
  kind: Kind;
  title: string;
  subtitle: string;
  tags: string[];
  updatedAt: number;
  onDelete: () => void;
}

const KIND_LABELS: Record<Kind, string> = {
  phrase: "Saved phrase",
  taan: "Saved taan",
  alankar: "Saved alankar",
  "bol composition": "Bol composition",
  bandish: "Bandish",
  "repertoire item": "Repertoire item",
  reflection: "Reflection",
};

function buildRows(): LibraryRow[] {
  const rows: LibraryRow[] = [];

  for (const p of loadPhrases()) {
    rows.push({ id: p.id, kind: "phrase", title: p.name, subtitle: p.text, tags: p.tags, updatedAt: p.updatedAt, onDelete: () => deletePhrase(p.id) });
  }
  for (const t of loadTaans()) {
    rows.push({ id: t.id, kind: "taan", title: t.name, subtitle: t.text, tags: t.tags, updatedAt: t.updatedAt, onDelete: () => deleteTaan(t.id) });
  }
  for (const a of loadAlankars()) {
    rows.push({ id: a.id, kind: "alankar", title: a.name, subtitle: a.text, tags: a.tags, updatedAt: a.updatedAt, onDelete: () => deleteAlankar(a.id) });
  }
  for (const c of loadCompositions()) {
    rows.push({ id: c.id, kind: "bol composition", title: c.name, subtitle: c.text, tags: c.tags, updatedAt: c.updatedAt, onDelete: () => deleteComposition(c.id) });
  }
  for (const b of loadBandishes()) {
    rows.push({
      id: b.id,
      kind: "bandish",
      title: b.name,
      subtitle: `${b.raga} · ${b.taal}${(b.history ?? []).length > 0 ? ` · ${b.history!.length} earlier version${b.history!.length === 1 ? "" : "s"}` : ""}`,
      tags: b.tags ?? [],
      updatedAt: b.updatedAt,
      onDelete: () => deleteBandish(b.id),
    });
  }
  for (const r of loadRepertoire()) {
    rows.push({
      id: r.id,
      kind: "repertoire item",
      title: r.bandishName,
      subtitle: `${r.raga} · ${r.taal} · ${r.takes.length} take${r.takes.length === 1 ? "" : "s"} logged`,
      tags: [],
      updatedAt: r.updatedAt,
      onDelete: () => deleteRepertoireItem(r.id),
    });
  }
  for (const r of loadReflections()) {
    rows.push({
      id: r.id,
      kind: "reflection",
      title: r.context,
      subtitle: r.stable || r.needsAttention || r.nextTime || "(no notes)",
      tags: [],
      updatedAt: r.createdAt,
      onDelete: () => deleteReflection(r.id),
    });
  }

  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export default function MyLibrary() {
  const [rows, setRows] = useState<LibraryRow[]>(() => buildRows());
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<Kind | "all">("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (kindFilter !== "all" && r.kind !== kindFilter) return false;
      if (!q) return true;
      return r.title.toLowerCase().includes(q) || r.subtitle.toLowerCase().includes(q) || r.tags.some((t) => t.toLowerCase().includes(q));
    });
  }, [rows, query, kindFilter]);

  const kindsPresent = useMemo(() => Array.from(new Set(rows.map((r) => r.kind))), [rows]);

  const exportAll = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      phrases: loadPhrases(),
      taans: loadTaans(),
      alankars: loadAlankars(),
      bolCompositions: loadCompositions(),
      bandishes: loadBandishes(),
      repertoire: loadRepertoire(),
      reflections: loadReflections(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sarema_my_library_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const removeRow = (row: LibraryRow) => {
    row.onDelete();
    setRows(buildRows());
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">My Library</h1>
          <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
            Everything you've saved across this app, in one searchable place — phrases, taans, alankars, bol
            compositions, bandishes, repertoire items, and reflections. Everything here is yours: kept only on this
            device, exportable in full, and deletable at any time.
          </p>
        </div>
        <button
          onClick={exportAll}
          className="flex items-center gap-1.5 shrink-0 rounded-full border border-[var(--sarema-gold)]/50 bg-[var(--sarema-gold)]/10 text-[var(--sarema-gold)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--sarema-gold)]/20"
        >
          <Download size={13} /> Export everything (JSON)
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[12rem]">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--sarema-ivory-dim)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, content, or tag…"
            className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] pl-8 pr-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          />
        </div>
        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as Kind | "all")}
          className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
        >
          <option value="all">All types</option>
          {kindsPresent.map((k) => (
            <option key={k} value={k}>
              {KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 && (
        <p className="text-sm text-[var(--sarema-ivory-dim)] py-6 text-center">
          {rows.length === 0 ? "Nothing saved yet — items you save across the app's tools will show up here." : "No items match that search."}
        </p>
      )}

      <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] divide-y divide-[var(--sarema-border)]">
        {filtered.map((row) => (
          <div key={`${row.kind}:${row.id}`} className="flex items-center gap-3 px-4 py-2.5">
            <span className="text-[10px] uppercase tracking-wide text-[var(--sarema-gold-soft)] shrink-0 w-28">{KIND_LABELS[row.kind]}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-[var(--sarema-ivory)] truncate">{row.title}</p>
              <p className="text-xs text-[var(--sarema-ivory-dim)]/80 truncate">
                {row.subtitle}
                {row.tags.length > 0 && <span className="text-[var(--sarema-gold-soft)]"> · {row.tags.join(", ")}</span>}
              </p>
            </div>
            <button onClick={() => removeRow(row)} title="Delete" className="text-[var(--sarema-ivory-dim)] hover:text-red-400 shrink-0">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
