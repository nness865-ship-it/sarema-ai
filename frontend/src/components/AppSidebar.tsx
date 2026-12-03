/** The app's primary navigation — a collapsible sidebar grouped by what a
 * learner is actually doing (overview, analysis, learning, practice,
 * creation, progress, system), replacing the old single-row pill nav that
 * had grown to 15 items and overflowed on anything but a very wide window.
 * Every view this sidebar can reach was already reachable before; nothing
 * here is a new, unconnected destination. */
import {
  BarChart3,
  BookOpen,
  BookmarkCheck,
  Calendar,
  ChevronsLeft,
  ChevronsRight,
  Disc3,
  Ear,
  Gauge,
  Guitar,
  Languages,
  LayoutGrid,
  Library,
  Music4,
  Notebook,
  PenSquare,
  Settings,
  TrendingUp,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect } from "react";
import type { View } from "../types/view";

interface NavItem {
  id: View;
  label: string;
  icon: LucideIcon;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  { label: "Overview", items: [
    { id: "landing", label: "Dashboard", icon: LayoutGrid },
    { id: "library", label: "My Library", icon: Library },
  ]},
  { label: "Analysis", items: [
    { id: "analyze", label: "Audio Analysis", icon: BarChart3 },
  ]},
  { label: "Learning", items: [
    { id: "guru", label: "Guru", icon: Guitar },
    { id: "ragas", label: "Raga Library", icon: Music4 },
    { id: "lessons", label: "Lessons", icon: BookOpen },
    { id: "glossary", label: "Glossary", icon: Languages },
    { id: "reference", label: "Reference", icon: Notebook },
  ]},
  { label: "Practice", items: [
    { id: "riyaz", label: "Riyaz Studio", icon: Disc3 },
    { id: "ear", label: "Ear Training", icon: Ear },
    { id: "review", label: "Spaced Review", icon: BookmarkCheck },
    { id: "plan", label: "Daily Plan", icon: Calendar },
  ]},
  { label: "Creation", items: [
    { id: "bandish", label: "Bandish Maker", icon: PenSquare },
  ]},
  { label: "Progress", items: [
    { id: "prep", label: "Performance Prep", icon: Gauge },
    { id: "weekly", label: "Weekly Review", icon: TrendingUp },
  ]},
  { label: "System", items: [
    { id: "settings", label: "Settings", icon: Settings },
  ]},
];

export const PAGE_TITLES: Record<View, string> = Object.fromEntries(
  NAV_GROUPS.flatMap((g) => g.items.map((i) => [i.id, i.label]))
) as Record<View, string>;

interface Props {
  view: View;
  setView: (v: View) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export default function AppSidebar({ view, setView, collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }: Props) {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, onCloseMobile]);

  const body = (
    <>
      <div className={`flex items-center gap-2.5 px-4 py-4 shrink-0 ${collapsed ? "justify-center px-2" : ""}`}>
        <Music4 className="text-[var(--sarema-gold)] shrink-0" size={20} />
        {!collapsed && <span className="font-display text-base font-medium tracking-wide text-[var(--sarema-ivory)] truncate">SaReMa AI</span>}
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="px-2.5 mb-1 text-[10px] font-medium uppercase tracking-wider text-[var(--sarema-ivory-dim)]/60">{group.label}</p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    title={collapsed ? item.label : undefined}
                    onClick={() => {
                      setView(item.id);
                      onCloseMobile();
                    }}
                    className={`relative w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                      collapsed ? "justify-center" : ""
                    } ${
                      active
                        ? "bg-[var(--sarema-gold)]/12 text-[var(--sarema-gold)] font-medium"
                        : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)] hover:bg-[var(--sarema-surface-2)]"
                    }`}
                  >
                    {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-[var(--sarema-gold)]" />}
                    <Icon size={16} className="shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <button
        onClick={onToggleCollapsed}
        className="hidden md:flex items-center gap-2 mx-2 mb-3 px-2.5 py-2 rounded-md text-xs text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)] hover:bg-[var(--sarema-surface-2)] shrink-0"
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
        {!collapsed && <span>Collapse</span>}
      </button>
    </>
  );

  return (
    <>
      {/* Desktop: persistent sidebar, width toggles between full and icon-only */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-[var(--sarema-border)] bg-[var(--sarema-surface)] transition-[width] duration-200 ${
          collapsed ? "w-16" : "w-60"
        }`}
      >
        {body}
      </aside>

      {/* Mobile: off-canvas drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex">
          <div className="absolute inset-0 bg-black/60 animate-[fade-in_0.15s_ease-out]" onClick={onCloseMobile} />
          <aside className="relative z-10 flex flex-col w-64 max-w-[80vw] h-full bg-[var(--sarema-surface)] border-r border-[var(--sarema-border)] animate-[drawer-in_0.18s_ease-out]">
            <button onClick={onCloseMobile} className="absolute top-3 right-3 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]" title="Close menu">
              <X size={18} />
            </button>
            {body}
          </aside>
        </div>
      )}
    </>
  );
}
