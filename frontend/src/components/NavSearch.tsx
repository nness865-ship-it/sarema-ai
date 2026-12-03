/** A quick jump-to-page search for the header — the top-nav search the
 * original sidebar-shell work (Ch. "Phase 4") left out. Searches only the
 * real destinations already in the sidebar's own NAV_GROUPS, so results are
 * never anything the app can't actually navigate to. A global "/" shortcut
 * focuses it from anywhere (Phase 14), the same convention GitHub/Linear/
 * Slack use, skipped whenever focus is already in a text field so it never
 * steals a literal "/" the learner is typing into a phrase or lyric. */
import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { NAV_GROUPS } from "./AppSidebar";
import type { View } from "../types/view";

interface Props {
  onNavigate: (view: View) => void;
}

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })));

function isTypingTarget(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el as HTMLElement).isContentEditable;
}

export default function NavSearch({ onNavigate }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(document.activeElement)) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, []);

  useEffect(() => {
    setHighlighted(0);
  }, [query]);

  const go = (id: View) => {
    onNavigate(id);
    setQuery("");
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div ref={rootRef} className="relative w-full max-w-xs hidden sm:block">
      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--sarema-ivory-dim)] pointer-events-none" />
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          setOpen(true);
          setFocused(true);
        }}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlighted((h) => Math.min(h + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlighted((h) => Math.max(h - 1, 0));
          } else if (e.key === "Enter" && results[highlighted]) {
            go(results[highlighted].id);
          } else if (e.key === "Escape") {
            setOpen(false);
            inputRef.current?.blur();
          }
        }}
        placeholder="Jump to a page…"
        className="w-full rounded-full border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] pl-8 pr-7 py-1.5 text-sm text-[var(--sarema-ivory)] placeholder:text-[var(--sarema-ivory-dim)]/70"
      />
      {query ? (
        <button
          onClick={() => setQuery("")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
          title="Clear"
        >
          <X size={13} />
        </button>
      ) : (
        !focused && (
          <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] px-1.5 py-0.5 rounded border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)]/70 pointer-events-none">
            /
          </kbd>
        )
      )}
      {open && query.trim() && (
        <div className="absolute left-0 right-0 mt-1.5 rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] shadow-lg overflow-hidden z-30 max-h-72 overflow-y-auto">
          {results.length === 0 ? (
            <p className="px-3 py-2.5 text-sm text-[var(--sarema-ivory-dim)]">No page matches "{query}".</p>
          ) : (
            results.map((r, i) => {
              const Icon = r.icon;
              return (
                <button
                  key={r.id}
                  onClick={() => go(r.id)}
                  onMouseEnter={() => setHighlighted(i)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left text-[var(--sarema-ivory)] ${
                    i === highlighted ? "bg-[var(--sarema-surface-2)]" : ""
                  }`}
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
