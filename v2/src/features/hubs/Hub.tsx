import type { ReactNode } from "react";
import { useNav } from "@/app/routes";
import { cx } from "@/ui/kit";

type Tab = { id: string; label: string; render: () => ReactNode };

function Pills({ tabs, active, onPick }: { tabs: Tab[]; active: string; onPick: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-full border border-line bg-ink-2 p-0.5">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onPick(t.id)} className={cx("rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors", t.id === active ? "bg-fg text-ink" : "text-fg-dim hover:text-fg")}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A page that gathers related screens under tabs.
 * Full: big title with the tabs beside it. Compact: just the tabs, for screens that bring their own title.
 */
export function Hub({ eyebrow, title, tabs, compact, classic = true }: { eyebrow: string; title: string; tabs: Tab[]; compact?: boolean; classic?: boolean }) {
  const { sub, setSub } = useNav();
  const active = tabs.find((t) => t.id === sub) ?? tabs[0];
  if (compact)
    return (
      <div className="fade-up">
        <div className="mb-7 flex flex-wrap items-center gap-3">
          <span className="text-[12px] font-medium text-fg-faint">{title}</span>
          <Pills tabs={tabs} active={active.id} onPick={setSub} />
        </div>
        <div key={active.id}>{active.render()}</div>
      </div>
    );
  return (
    <div className="fade-up">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.18em] text-fg-faint">{eyebrow}</p>
          <h1 className="display text-[44px] leading-none">{title}</h1>
        </div>
        <Pills tabs={tabs} active={active.id} onPick={setSub} />
      </div>
      <div key={active.id} className={cx(classic && "classic hub-body", "space-y-6")}>{active.render()}</div>
    </div>
  );
}
