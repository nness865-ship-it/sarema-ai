import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { DESTINATIONS, useNav } from "./routes";
import { cx } from "@/ui/kit";

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const go = useNav((s) => s.go);
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return DESTINATIONS;
    return DESTINATIONS.filter((r) => `${r.label} ${r.to} ${r.blurb} ${r.keywords ?? ""}`.toLowerCase().includes(s));
  }, [q]);

  useEffect(() => {
    if (open) {
      setQ("");
      setI(0);
      setTimeout(() => input.current?.focus(), 10);
    }
  }, [open]);

  if (!open) return null;
  const pick = (id: string) => {
    go(id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-[14vh] backdrop-blur-sm" onMouseDown={onClose}>
      <div className="fade-up w-[560px] overflow-hidden rounded-2xl border border-line-strong bg-ink-2 shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={15} className="text-fg-faint" />
          <input
            ref={input}
            value={q}
            onChange={(e) => { setQ(e.target.value); setI(0); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") { e.preventDefault(); setI((v) => Math.min(results.length - 1, v + 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setI((v) => Math.max(0, v - 1)); }
              if (e.key === "Enter" && results[i]) pick(results[i].to);
            }}
            placeholder="Go to…"
            className="h-12 flex-1 bg-transparent text-[14px] text-fg outline-none placeholder:text-fg-faint"
          />
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-1.5">
          {results.map((r, idx) => (
            <li key={r.to}>
              <button
                onMouseEnter={() => setI(idx)}
                onClick={() => pick(r.to)}
                className={cx("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left", idx === i ? "bg-ink-4" : "")}
              >
                <r.icon size={15} className={idx === i ? "text-saffron" : "text-fg-faint"} />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] text-fg">{r.label}</div>
                  <div className="truncate text-[11px] text-fg-faint">{r.blurb}</div>
                </div>
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-6 text-center text-[12px] text-fg-faint">Nothing matches “{q}”.</li>}
        </ul>
      </div>
    </div>
  );
}
