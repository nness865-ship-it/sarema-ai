import { useEffect, useState } from "react";
import { LogOut, Menu } from "lucide-react";
import DashboardPage from "./pages/DashboardPage";
import AnalyzeApp from "./pages/AnalyzeApp";
import RiyazTools from "./pages/RiyazTools";
import GuruPage from "./pages/GuruPage";
import AuthPage from "./pages/AuthPage";
import RagaLibraryPage from "./pages/RagaLibraryPage";
import GlossaryPage from "./pages/GlossaryPage";
import ReviewPage from "./pages/ReviewPage";
import EarTrainingPage from "./pages/EarTrainingPage";
import BandishMaker from "./pages/BandishMaker";
import PerformancePrep from "./pages/PerformancePrep";
import DailyPlanner from "./pages/DailyPlanner";
import WeeklyReview from "./pages/WeeklyReview";
import LessonsPage from "./pages/LessonsPage";
import SaveFeedbackToast from "./components/SaveFeedbackToast";
import MyLibrary from "./pages/MyLibrary";
import ReferenceLibrary from "./pages/ReferenceLibrary";
import SettingsPage from "./pages/SettingsPage";
import AppSidebar, { PAGE_TITLES } from "./components/AppSidebar";
import ErrorBoundary from "./components/ErrorBoundary";
import NavSearch from "./components/NavSearch";
import { useAuth } from "./contexts/AuthContext";
import type { View } from "./types/view";

const SIDEBAR_COLLAPSED_KEY = "sarema:sidebar_collapsed";

export default function App() {
  const { user, loading, logout } = useAuth();
  const [view, setView] = useState<View>("landing");
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  // Lets a component elsewhere in the tree (e.g. the Guru chat, after
  // building a custom taal) switch the active page without any shared
  // routing/context — it just dispatches this event and we pick it up here.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ view?: View }>).detail;
      if (detail?.view) setView(detail.view);
    };
    window.addEventListener("sarema:navigate", handler);
    return () => window.removeEventListener("sarema:navigate", handler);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // best-effort persistence only
      }
      return next;
    });
  };

  if (loading) {
    return <div className="min-h-screen" />;
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <div className="min-h-screen flex">
      <AppSidebar
        view={view}
        setView={setView}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 border-b border-[var(--sarema-border)]/70 px-4 md:px-6 py-3.5 flex items-center justify-between bg-[var(--sarema-bg)]/85 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="md:hidden text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
              title="Open menu"
            >
              <Menu size={20} />
            </button>
            <h1 className="text-sm font-medium text-[var(--sarema-ivory)] truncate">{PAGE_TITLES[view]}</h1>
          </div>
          <NavSearch onNavigate={setView} />
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-sm text-[var(--sarema-ivory-dim)] hidden sm:inline">{user.displayName}</span>
            <button
              onClick={logout}
              title="Log out"
              className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-full border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-danger)]/50 hover:text-[var(--sarema-danger)]"
            >
              <LogOut size={13} /> Log out
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0">
          <ErrorBoundary fullScreen={false} key={view}>
          <div className="page-fade-in">
          {view === "landing" ? (
            <DashboardPage onNavigate={setView} />
          ) : view === "analyze" ? (
            <AnalyzeApp />
          ) : view === "riyaz" ? (
            <RiyazTools />
          ) : view === "ragas" ? (
            <RagaLibraryPage />
          ) : view === "glossary" ? (
            <GlossaryPage />
          ) : view === "review" ? (
            <ReviewPage />
          ) : view === "ear" ? (
            <EarTrainingPage />
          ) : view === "bandish" ? (
            <BandishMaker />
          ) : view === "prep" ? (
            <PerformancePrep />
          ) : view === "plan" ? (
            <DailyPlanner />
          ) : view === "weekly" ? (
            <WeeklyReview />
          ) : view === "lessons" ? (
            <LessonsPage />
          ) : view === "reference" ? (
            <ReferenceLibrary />
          ) : view === "library" ? (
            <MyLibrary />
          ) : view === "settings" ? (
            <SettingsPage />
          ) : (
            <GuruPage />
          )}
          </div>
          </ErrorBoundary>
        </main>
      </div>
      <SaveFeedbackToast />
    </div>
  );
}
