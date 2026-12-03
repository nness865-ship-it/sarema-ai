import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { getRagaLibrary, getTaals } from "../services/api";
import {
  addTake,
  deleteRepertoireItem,
  deleteTake,
  loadRepertoire,
  saveRepertoireItem,
  type RepertoireItem,
} from "../utils/repertoire";
import RehearsalCountIn from "../components/RehearsalCountIn";
import PostSessionReflection from "../components/PostSessionReflection";
import type { RagaLibraryEntry, TaalDef } from "../types/analysis";

export default function PerformancePrep() {
  const [items, setItems] = useState<RepertoireItem[]>(() => loadRepertoire());
  const [ragas, setRagas] = useState<RagaLibraryEntry[]>([]);
  const [taals, setTaals] = useState<TaalDef[]>([]);
  const [bandishName, setBandishName] = useState("");
  const [ragaName, setRagaName] = useState("");
  const [taalName, setTaalName] = useState("");
  const [tempo, setTempo] = useState(60);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [takeDrafts, setTakeDrafts] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    getRagaLibrary()
      .then((list) => {
        setRagas(list);
        setRagaName(list[0]?.name ?? "");
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load ragas or taals."));
    getTaals()
      .then((list) => {
        setTaals(list);
        setTaalName((list.find((t) => t.name === "Teentaal") ?? list[0])?.name ?? "");
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load ragas or taals."));
  }, []);

  const addItem = () => {
    if (!bandishName.trim()) return;
    const now = Date.now();
    const entry: RepertoireItem = {
      id: crypto.randomUUID(),
      bandishName: bandishName.trim(),
      raga: ragaName,
      taal: taalName,
      tempoTargetBpm: tempo,
      notes: "",
      takes: [],
      createdAt: now,
      updatedAt: now,
    };
    setItems(saveRepertoireItem(entry));
    setBandishName("");
  };

  const updateNotes = (item: RepertoireItem, notes: string) => {
    setItems(saveRepertoireItem({ ...item, notes, updatedAt: Date.now() }));
  };

  const saveTake = (itemId: string) => {
    const note = (takeDrafts[itemId] ?? "").trim();
    if (!note) return;
    setItems(addTake(itemId, note));
    setTakeDrafts((d) => ({ ...d, [itemId]: "" }));
  };

  const taalMatras = (name: string) => taals.find((t) => t.name === name)?.matras ?? 16;

  return (
    <div className="max-w-3xl mx-auto px-6 py-8 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Performance Prep</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          A repertoire checklist for pieces you're preparing — tempo target, your own notes, a rehearsal count-in
          with section looping, and a log of takes over time. Takes here are your own notes about how a practice
          attempt went, not audio (record in Karaoke Riyaz or Analyze, then log it here) — and nothing here ranks
          one take against another; that judgment stays yours.
        </p>
      </div>

      {loadError && (
        <div className="rounded-lg border border-[var(--sarema-danger)]/50 bg-[var(--sarema-danger)]/10 p-4 text-sm text-[var(--sarema-danger)]">
          {loadError}
        </div>
      )}

      <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
        <h3 className="text-sm text-[var(--sarema-ivory)] mb-3">Add a piece</h3>
        <div className="flex flex-wrap items-end gap-2">
          <input
            value={bandishName}
            onChange={(e) => setBandishName(e.target.value)}
            placeholder="Bandish / piece name"
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          />
          <select value={ragaName} onChange={(e) => setRagaName(e.target.value)} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]">
            {ragas.map((r) => (
              <option key={r.name} value={r.name}>{r.name}</option>
            ))}
          </select>
          <select value={taalName} onChange={(e) => setTaalName(e.target.value)} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]">
            {taals.map((t) => (
              <option key={t.name} value={t.name}>{t.name} ({t.matras})</option>
            ))}
          </select>
          <label className="text-xs text-[var(--sarema-ivory-dim)]">
            Tempo target{" "}
            <input
              type="number"
              min={20}
              max={200}
              value={tempo}
              onChange={(e) => setTempo(parseInt(e.target.value, 10) || 60)}
              className="w-16 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-1.5 py-1 text-[var(--sarema-ivory)] mx-1"
            />
            bpm
          </label>
          <button onClick={addItem} className="flex items-center gap-1 rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium">
            <Plus size={14} /> Add
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-[var(--sarema-ivory-dim)]">Nothing in your repertoire checklist yet — add a piece above.</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
              <div className="flex items-center gap-2">
                <button onClick={() => setExpanded(expanded === item.id ? null : item.id)} className="flex-1 text-left">
                  <span className="text-[var(--sarema-ivory)] font-medium">{item.bandishName}</span>{" "}
                  <span className="text-xs text-[var(--sarema-ivory-dim)]">
                    {item.raga} · {item.taal} · {item.tempoTargetBpm} bpm target · {item.takes.length} take{item.takes.length === 1 ? "" : "s"} logged
                  </span>
                </button>
                <button onClick={() => setItems(deleteRepertoireItem(item.id))} className="text-[var(--sarema-ivory-dim)] hover:text-red-400">
                  <Trash2 size={14} />
                </button>
              </div>

              {expanded === item.id && (
                <div className="mt-3 space-y-3 border-t border-[var(--sarema-border)] pt-3">
                  <div>
                    <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Phrase-specific notes</label>
                    <textarea
                      value={item.notes}
                      onChange={(e) => updateNotes(item, e.target.value)}
                      rows={2}
                      placeholder="e.g. watch the sam on the antara, breathe before the taan"
                      className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)]"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Rehearsal mode</label>
                    <RehearsalCountIn tempoBpm={item.tempoTargetBpm} matrasPerCycle={taalMatras(item.taal)} />
                    <div className="mt-2">
                      <PostSessionReflection context={`Performance Prep — ${item.bandishName}`} />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Log a take</label>
                    <div className="flex gap-2">
                      <input
                        value={takeDrafts[item.id] ?? ""}
                        onChange={(e) => setTakeDrafts((d) => ({ ...d, [item.id]: e.target.value }))}
                        placeholder="What felt stable, what to work on…"
                        className="flex-1 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-1.5 text-sm text-[var(--sarema-ivory)]"
                      />
                      <button onClick={() => saveTake(item.id)} className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium">
                        Log
                      </button>
                    </div>
                    {item.takes.length > 0 && (
                      <ul className="mt-2 space-y-1.5">
                        {[...item.takes].reverse().map((t) => (
                          <li key={t.id} className="flex items-start gap-2 text-xs text-[var(--sarema-ivory-dim)]">
                            <span className="text-[var(--sarema-ivory-dim)]/60 shrink-0">
                              {new Date(t.createdAt).toLocaleDateString()}
                            </span>
                            <span className="flex-1 text-[var(--sarema-ivory)]">{t.note}</span>
                            <button onClick={() => setItems(deleteTake(item.id, t.id))} className="text-[var(--sarema-ivory-dim)] hover:text-red-400 shrink-0">
                              <Trash2 size={12} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
