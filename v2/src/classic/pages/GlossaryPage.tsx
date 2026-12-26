import { useEffect, useMemo, useState } from "react";
import { BookmarkPlus, Search } from "lucide-react";
import { getGlossary } from "../services/api";
import { addSrsItem, loadSrsItems } from "../utils/spacedRepetition";
import type { GlossaryTermEntry } from "../types/analysis";

export default function GlossaryPage() {
  const [terms, setTerms] = useState<GlossaryTermEntry[]>([]);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [queued, setQueued] = useState<Set<string>>(() => new Set(loadSrsItems().map((i) => i.id)));
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    getGlossary()
      .then(setTerms)
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load the glossary."));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return terms;
    return terms.filter((t) => t.term.toLowerCase().includes(q) || t.short.toLowerCase().includes(q));
  }, [terms, query]);

  return (
    <div className="max-w-3xl mx-auto px-6 py-8 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Glossary</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          Every Hindustani-music term used anywhere in this app, in plain language first, with a deeper note for
          advanced learners and where the concept actually shows up elsewhere. Look here any time a label leaves you
          guessing.
        </p>
      </div>

      {loadError && (
        <div className="rounded-lg border border-[var(--sarema-danger)]/50 bg-[var(--sarema-danger)]/10 p-4 text-sm text-[var(--sarema-danger)]">
          {loadError}
        </div>
      )}

      <div className="relative">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--sarema-ivory-dim)]" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search terms…"
          className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] pl-8 pr-2 py-2 text-sm text-[var(--sarema-ivory)]"
        />
      </div>

      <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] divide-y divide-[var(--sarema-border)]">
        {filtered.map((t) => (
          <div key={t.term} className="p-4">
            <button onClick={() => setExpanded(expanded === t.term ? null : t.term)} className="w-full text-left">
              <span className="text-sm font-medium text-[var(--sarema-ivory)]">{t.term}</span>
              <p className="text-xs text-[var(--sarema-ivory-dim)] mt-1">{t.short}</p>
            </button>
            {expanded === t.term && (
              <div className="mt-2 pt-2 border-t border-[var(--sarema-border)]">
                <p className="text-xs text-[var(--sarema-ivory-dim)]/80 mb-2">{t.deeper}</p>
                {t.used_in.length > 0 && (
                  <p className="text-xs text-[var(--sarema-gold-soft)] mb-2">Used in: {t.used_in.join(", ")}</p>
                )}
                <button
                  disabled={queued.has(`glossary:${t.term}`)}
                  onClick={() => {
                    addSrsItem("glossary", t.term, t.term, `What is "${t.term}"?`, t.short);
                    setQueued((s) => new Set(s).add(`glossary:${t.term}`));
                  }}
                  className="flex items-center gap-1 text-xs rounded border border-[var(--sarema-border)] px-2 py-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)] disabled:opacity-40"
                >
                  <BookmarkPlus size={12} /> {queued.has(`glossary:${t.term}`) ? "In review queue" : "Add to review"}
                </button>
              </div>
            )}
          </div>
        ))}
        {filtered.length === 0 && !loadError && <p className="text-sm text-[var(--sarema-ivory-dim)] p-4">No terms match that search.</p>}
      </div>
    </div>
  );
}
