import { useEffect, useState } from "react";
import { LogOut, Music4, Settings } from "lucide-react";
import LandingPage from "./pages/LandingPage";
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
import { useAuth } from "./contexts/AuthContext";

type View = "landing" | "analyze" | "riyaz" | "guru" | "ragas" | "glossary" | "review" | "ear" | "bandish" | "prep" | "plan" | "weekly" | "lessons" | "reference" | "library" | "settings";

export default function App() {
  const { user, loading, logout } = useAuth();
  const [view, setView] = useState<View>("landing");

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

  if (loading) {
    return <div className="min-h-screen" />;
  }

  if (!user) {
    return <AuthPage />;
  }

  if (view === "landing") {
    return (
      <LandingPage onAnalyze={() => setView("analyze")} onRiyaz={() => setView("riyaz")} onGuru={() => setView("guru")} />
    );
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-[var(--sarema-border)]/70 px-6 py-3.5 flex items-center justify-between bg-[var(--sarema-bg)]/85 backdrop-blur-md">
        <button onClick={() => setView("landing")} className="flex items-center gap-2.5 hover:opacity-80 transition-opacity">
          <Music4 className="text-[var(--sarema-gold)]" size={20} />
          <span className="font-display text-base font-medium tracking-wide text-[var(--sarema-ivory)]">SaReMa AI</span>
        </button>
        <nav className="flex items-center gap-1 bg-[var(--sarema-surface)] border border-[var(--sarema-border)] rounded-full p-1">
          <button
            onClick={() => setView("analyze")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "analyze" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Analyze
          </button>
          <button
            onClick={() => setView("riyaz")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "riyaz" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Riyaz Tools
          </button>
          <button
            onClick={() => setView("guru")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "guru" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Guru
          </button>
          <button
            onClick={() => setView("ragas")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "ragas" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Ragas
          </button>
          <button
            onClick={() => setView("glossary")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "glossary" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Glossary
          </button>
          <button
            onClick={() => setView("review")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "review" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Review
          </button>
          <button
            onClick={() => setView("ear")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "ear" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Ear Training
          </button>
          <button
            onClick={() => setView("bandish")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "bandish" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Bandish Maker
          </button>
          <button
            onClick={() => setView("prep")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "prep" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Performance Prep
          </button>
          <button
            onClick={() => setView("plan")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "plan" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Daily Plan
          </button>
          <button
            onClick={() => setView("weekly")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "weekly" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Weekly Review
          </button>
          <button
            onClick={() => setView("lessons")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "lessons" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Lessons
          </button>
          <button
            onClick={() => setView("reference")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "reference" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            Reference
          </button>
          <button
            onClick={() => setView("library")}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
              view === "library" ? "bg-[var(--sarema-gold)] text-[#15130f]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            My Library
          </button>
        </nav>
        <div className="flex items-center gap-3">
          <span className="text-sm text-[var(--sarema-ivory-dim)] hidden sm:inline">{user.displayName}</span>
          <button
            onClick={() => setView("settings")}
            title="Settings & data"
            className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-full border ${
              view === "settings"
                ? "border-[var(--sarema-gold)]/60 text-[var(--sarema-gold)]"
                : "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            <Settings size={13} /> Settings
          </button>
          <button
            onClick={logout}
            title="Log out"
            className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-full border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] hover:border-[var(--sarema-danger)]/50 hover:text-[var(--sarema-danger)]"
          >
            <LogOut size={13} /> Log out
          </button>
        </div>
      </header>

      <main>
        {view === "analyze" ? (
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
      </main>
      <SaveFeedbackToast />
    </div>
  );
}
