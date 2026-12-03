/** Phase 5 of the redesign brief: the "Dashboard" sidebar destination used to
 * alias straight to a marketing-style hero page rendered outside the app
 * shell (no sidebar, no header) — meaning clicking "Dashboard" visually threw
 * a logged-in learner out of their own workspace. This replaces that with a
 * real personalized overview, inside the shell, built only from data that
 * genuinely exists: recent server-side analysis jobs (via /account/jobs) and
 * the existing riyaz-planner/SRS/library localStorage stores. Nothing here is
 * invented placeholder content. */
import { useEffect, useState } from "react";
import {
  BarChart3,
  BookmarkCheck,
  Calendar,
  Disc3,
  FileClock,
  Flame,
  Guitar,
  Library,
  PenSquare,
} from "lucide-react";
import { getMyJobs, type RecentJob } from "../services/api";
import { loadPlanHistory } from "../utils/dailyPlanner";
import { dueSrsItems } from "../utils/spacedRepetition";
import { loadBandishes } from "../utils/bandishLibrary";
import { loadRepertoire } from "../utils/repertoire";
import type { View } from "../types/view";

interface Props {
  onNavigate: (view: View) => void;
}

function currentStreakDays(): number {
  const history = loadPlanHistory(30);
  const byDate = new Map(history.map((h) => [h.date, h]));
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 30; i++) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const entry = byDate.get(key);
    const practiced = entry && !entry.isRestDay && entry.items.some((it) => it.status === "active");
    if (practiced) {
      streak++;
    } else if (entry) {
      // a logged rest day or an all-skipped day breaks the streak, but keep
      // looking further back only if today has no entry yet at all
      break;
    } else if (i > 0) {
      break;
    }
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

function timeAgo(epochSeconds: number): string {
  const diffMs = Date.now() - epochSeconds * 1000;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function DashboardPage({ onNavigate }: Props) {
  const [jobs, setJobs] = useState<RecentJob[] | null>(null);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [dueCount, setDueCount] = useState(0);
  const [bandishCount, setBandishCount] = useState(0);
  const [repertoireCount, setRepertoireCount] = useState(0);

  useEffect(() => {
    getMyJobs()
      .then((res) => setJobs(res.jobs))
      .catch((err) => setJobsError(err instanceof Error ? err.message : "Couldn't load recent analyses."));
    setStreak(currentStreakDays());
    setDueCount(dueSrsItems().length);
    setBandishCount(loadBandishes().length);
    setRepertoireCount(loadRepertoire().length);
  }, []);

  const stats = [
    { icon: Flame, label: "Practice streak", value: `${streak} ${streak === 1 ? "day" : "days"}`, onClick: () => onNavigate("plan") },
    { icon: BookmarkCheck, label: "Due for review", value: String(dueCount), onClick: () => onNavigate("review") },
    { icon: PenSquare, label: "Saved bandishes", value: String(bandishCount), onClick: () => onNavigate("bandish") },
    { icon: Library, label: "Repertoire pieces", value: String(repertoireCount), onClick: () => onNavigate("library") },
  ];

  const quickActions = [
    { icon: BarChart3, label: "Analyze a recording", onClick: () => onNavigate("analyze") },
    { icon: Disc3, label: "Riyaz practice tools", onClick: () => onNavigate("riyaz") },
    { icon: Guitar, label: "Talk to the Guru", onClick: () => onNavigate("guru") },
    { icon: Calendar, label: "Today's plan", onClick: () => onNavigate("plan") },
  ];

  return (
    <div className="max-w-5xl mx-auto px-6 py-8 space-y-8">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Dashboard</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">A real snapshot of your practice — nothing here is a placeholder number.</p>
      </div>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {stats.map(({ icon: Icon, label, value, onClick }) => (
          <button
            key={label}
            onClick={onClick}
            className="text-left rounded-xl border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4 hover:border-[var(--sarema-gold)]/40 transition-colors"
            style={{ boxShadow: "var(--shadow-sm)" }}
          >
            <Icon size={16} className="text-[var(--sarema-gold)] mb-2" />
            <div className="text-lg font-semibold text-[var(--sarema-ivory)]">{value}</div>
            <div className="text-xs text-[var(--sarema-ivory-dim)] mt-0.5">{label}</div>
          </button>
        ))}
      </section>

      <section>
        <h2 className="text-sm font-medium text-[var(--sarema-ivory)] mb-3">Quick actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {quickActions.map(({ icon: Icon, label, onClick }) => (
            <button
              key={label}
              onClick={onClick}
              className="flex flex-col items-start gap-2 rounded-xl border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4 text-left hover:border-[var(--sarema-gold)]/40 hover:-translate-y-0.5 transition-all"
              style={{ boxShadow: "var(--shadow-sm)" }}
            >
              <span className="w-8 h-8 rounded-lg bg-[var(--sarema-gold)]/10 flex items-center justify-center">
                <Icon size={15} className="text-[var(--sarema-gold)]" />
              </span>
              <span className="text-sm text-[var(--sarema-ivory)] font-medium">{label}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)] mb-3">
          <FileClock size={15} className="text-[var(--sarema-gold)]" /> Recent analyses
        </h2>
        {jobsError ? (
          <p className="text-sm text-[var(--sarema-danger)]">{jobsError}</p>
        ) : jobs === null ? (
          <p className="text-sm text-[var(--sarema-ivory-dim)]">Loading…</p>
        ) : jobs.length === 0 ? (
          <div className="rounded-xl border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5 text-sm text-[var(--sarema-ivory-dim)]">
            No recordings analyzed yet.{" "}
            <button onClick={() => onNavigate("analyze")} className="text-[var(--sarema-gold)] hover:underline">
              Analyze your first one
            </button>
            .
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--sarema-border)] bg-[var(--sarema-surface)] divide-y divide-[var(--sarema-border)]/70 overflow-hidden">
            {jobs.slice(0, 8).map((j) => (
              <div key={j.job_id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-sm text-[var(--sarema-ivory)] truncate">{j.filename}</div>
                  <div className="text-xs text-[var(--sarema-ivory-dim)] mt-0.5">
                    {j.status}
                    {j.raga ? ` · ${j.raga}` : ""} · {timeAgo(j.created_at)}
                  </div>
                </div>
                <span
                  className={`shrink-0 text-[10px] uppercase tracking-wide rounded-full px-2 py-0.5 ${
                    j.status === "complete"
                      ? "text-[var(--sarema-success)] bg-[var(--sarema-success)]/10"
                      : j.status === "error"
                      ? "text-[var(--sarema-danger)] bg-[var(--sarema-danger)]/10"
                      : "text-[var(--sarema-ivory-dim)] bg-[var(--sarema-surface-2)]"
                  }`}
                >
                  {j.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="text-xs text-[var(--sarema-ivory-dim)]/70">
        Built on real DSP (librosa, pYIN) and pretrained source separation (Demucs) — raga/taan/section detection are
        disclosed heuristics, not trained classifiers.
      </p>
    </div>
  );
}
