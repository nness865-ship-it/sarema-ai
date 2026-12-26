import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { CommandPalette } from "./CommandPalette";
import { NAV, routeById, useNav } from "./routes";
import { useAuth } from "@/classic/contexts/AuthContext";
import SaveFeedbackToast from "@/classic/components/SaveFeedbackToast";
import { Panel } from "@/ui/kit";

const PAGES: Record<string, React.ComponentType> = {
  home: lazy(() => import("@/features/home/HomePage")),
  learn: lazy(() => import("@/features/hubs/LearnPage")),
  riyaz: lazy(() => import("@/features/hubs/RiyazHub")),
  tools: lazy(() => import("@/features/hubs/ToolsHub")),
  studio: lazy(() => import("@/features/hubs/StudioHub")),
  settings: lazy(() => import("@/features/settings/SettingsPage")),
};

class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        <Panel title="Something broke on this screen">
          <pre className="whitespace-pre-wrap font-mono text-[12px] text-besur">{this.state.error.message}</pre>
        </Panel>
      );
    return this.props.children;
  }
}

function EngineNotice({ id }: { id: string }) {
  const { offline, retry } = useAuth();
  if (!offline || !routeById(id).engine) return null;
  return (
    <div className="mb-5 flex items-center justify-between gap-4 rounded-xl border border-saffron/25 bg-saffron/[0.06] px-4 py-3 text-[13px]">
      <span className="text-fg-dim">
        The analysis engine isn't answering yet. It starts with the app and needs the Python environment in <span className="font-mono text-fg">SaReMaPa/backend/venv</span>.
      </span>
      <button onClick={retry} className="shrink-0 text-saffron hover:underline">Retry</button>
    </div>
  );
}

export default function App() {
  const route = useNav((s) => s.route);
  const go = useNav((s) => s.go);
  const [palette, setPalette] = useState(false);

  // v1 screens navigate by dispatching "sarema:navigate" with their own view names.
  useEffect(() => {
    const onNav = (e: Event) => {
      const view = (e as CustomEvent<{ view?: string }>).detail?.view;
      if (view) go(view);
    };
    window.addEventListener("sarema:navigate", onNav);
    return () => window.removeEventListener("sarema:navigate", onNav);
  }, [go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((v) => !v);
      }
      if (e.metaKey && /^[1-9]$/.test(e.key)) {
        const r = NAV[Number(e.key) - 1];
        if (r) { e.preventDefault(); go(r.id); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const Page = PAGES[route];
  return (
    <div className="relative z-10 flex h-full">
      <Sidebar onPalette={() => setPalette(true)} />
      <main className="relative flex-1 overflow-y-auto">
        <div className="drag sticky top-0 z-10 h-12 bg-gradient-to-b from-ink via-ink/80 to-transparent" />
        <div className="mx-auto max-w-[1180px] px-10 pb-16">
          <EngineNotice id={route} />
          <Boundary key={route}>
            <Suspense fallback={null}>{Page ? <Page /> : null}</Suspense>
          </Boundary>
        </div>
      </main>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <SaveFeedbackToast />
    </div>
  );
}
