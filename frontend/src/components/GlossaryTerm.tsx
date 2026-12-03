import { useEffect, useRef, useState } from "react";
import { getGlossary } from "../services/api";
import type { GlossaryTermEntry } from "../types/analysis";

/**
 * Ch.26: "every unfamiliar term shown anywhere in the UI should be
 * clickable or hoverable straight into this glossary." Wrap any term with
 * <GlossaryTerm term="meend">meend</GlossaryTerm> — it renders the children
 * as a dotted-underline label and shows the glossary's definition in a
 * small popover on click (works on touch, unlike hover-only).
 */
export default function GlossaryTerm({ term, children }: { term: string; children: React.ReactNode }) {
  const [entry, setEntry] = useState<GlossaryTermEntry | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open || entry || loadError) return;
    getGlossary()
      .then((list) => {
        const found = list.find((g) => g.term.toLowerCase() === term.toLowerCase());
        if (found) setEntry(found);
        else setLoadError("Couldn't find this term.");
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load this term."));
  }, [open, entry, loadError, term]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  return (
    <span ref={ref} className="relative inline-block">
      <button
        onClick={() => setOpen((o) => !o)}
        className="underline decoration-dotted decoration-[var(--sarema-ivory-dim)] underline-offset-2 hover:decoration-[var(--sarema-gold)] hover:text-[var(--sarema-gold)]"
      >
        {children}
      </button>
      {open && (
        <span className="absolute left-0 top-full mt-1 z-30 w-64 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-3 text-xs text-[var(--sarema-ivory-dim)] shadow-lg block">
          {entry ? (
            <>
              <span className="block text-sm text-[var(--sarema-ivory)] font-medium mb-1">{entry.term}</span>
              <span className="block">{entry.short}</span>
            </>
          ) : loadError ? (
            <span className="text-[var(--sarema-danger)]">{loadError}</span>
          ) : (
            <span>Loading…</span>
          )}
        </span>
      )}
    </span>
  );
}
