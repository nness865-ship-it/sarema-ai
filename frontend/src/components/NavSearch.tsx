/** A quick jump-to-page search for the header — the top-nav search the
 * original sidebar-shell work (Ch. "Phase 4") left out. Searches only the
 * real destinations already in the sidebar's own NAV_GROUPS, so results are
 * never anything the app can't actually navigate to. */
import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { NAV_GROUPS } from "./AppSidebar";
import type { View } from "../types/view";

interface Props {
  onNavigate: (view: View) => void;
}

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })));

export default function NavSearch({ onNavigate }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const results = query.trim()
    ? ALL_ITEMS.filter((i) => i.label.toLowerCase().includes(query.trim().toLowerCase()))
    : [];

  useEffect(() => {
    const onClickAway = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickAway);
    return () => document.removeEventListener("mousedown", onClickAway);
  }, []);

  const go = (id: View) => {
    onNavigate(id);
    setQuery("");
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative w-full max-w-xs hidden sm:block">
      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--sarema-ivory-dim)] pointer-events-none" />
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) go(results[0].id);
          if (e.key === "Escape") setOpen(false);
        }}
        placeholder="Jump to a page…"
        className="w-full rounded-full border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] pl-8 pr-7 py-1.5 text-sm text-[var(--sarema-ivory)] placeholder:text-[var(--sarema-ivory-dim)]/70"
      />
      {query && (
        <button
          onClick={() => setQuery("")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
          title="Clear"
        >
          <X size={13} />
        </button>
      )}
      {open && query.trim() && (
        <div className="absolute left-0 right-0 mt-1.5 rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] shadow-lg overflow-hidden z-30 max-h-72 overflow-y-auto">
          {results.length === 0 ? (
            <p className="px-3 py-2.5 text-sm text-[var(--sarema-ivory-dim)]">No page matches "{query}".</p>
          ) : (
            results.map((r) => {
              const Icon = r.icon;
              return (
                <button
                  key={r.id}
                  onClick={() => go(r.id)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left text-[var(--sarema-ivory)] hover:bg-[var(--sarema-surface-2)]"
                >
                  <Icon size={14} className="text-[var(--sarema-gold)] shrink-0" />
                  <span className="truncate">{r.label}</span>
                  <span className="ml-auto text-xs text-[var(--sarema-ivory-dim)]/70 shrink-0">{r.group}</span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
