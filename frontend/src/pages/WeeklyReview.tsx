import { useState } from "react";
import { CalendarCheck, Sparkles } from "lucide-react";
import { generateWeeklyReview, type WeeklyReview as WeeklyReviewData } from "../utils/weeklyReview";

export default function WeeklyReview() {
  const [review, setReview] = useState<WeeklyReviewData | null>(null);

  const generate = () => setReview(generateWeeklyReview());

  const goAdjustPlan = () => {
    window.dispatchEvent(new CustomEvent("sarema:navigate", { detail: { view: "plan" } }));
  };

  return (
    <div className="max-w-3xl mx-auto px-6 py-8 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Weekly practice review</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          A short, specific look back at this week — built from your daily plan history and reflections, kept on
          this device. Never a score or a grade. Use it to adjust next week's plan, or ignore it entirely.
        </p>
      </div>

      {!review && (
        <button
          onClick={generate}
          className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)]"
        >
          <Sparkles size={14} /> Generate this week's review
        </button>
      )}

      {review && !review.hasData && (
        <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
          <p className="text-sm text-[var(--sarema-ivory-dim)]">
            No daily-plan activity or reflections logged on this device in the last 7 days yet — nothing to review
            yet. Try using the Daily Plan or logging a reflection after a session, then come back.
          </p>
        </div>
      )}

      {review && review.hasData && (
        <div className="space-y-4">
          <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5 space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)]">
              <CalendarCheck size={14} className="text-[var(--sarema-gold)]" /> This week
            </h3>
            <p className="text-xs text-[var(--sarema-ivory-dim)]">
              {review.activeDays} practice day{review.activeDays === 1 ? "" : "s"} · {review.restDays} rest day
              {review.restDays === 1 ? "" : "s"} logged.
            </p>
            {review.practicedSummary.length > 0 && (
              <ul className="text-xs text-[var(--sarema-ivory-dim)] list-disc list-inside space-y-0.5">
                {review.practicedSummary.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            )}
          </div>

          {(review.comfortable.length > 0 || review.challenging.length > 0) && (
            <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5 space-y-3">
              {review.comfortable.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-[var(--sarema-gold-soft)] mb-1">You marked as feeling stable</p>
                  <ul className="text-xs text-[var(--sarema-ivory-dim)] list-disc list-inside space-y-0.5">
                    {review.comfortable.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
              {review.challenging.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-[var(--sarema-ivory)] mb-1">You marked as needing attention</p>
                  <ul className="text-xs text-[var(--sarema-ivory-dim)] list-disc list-inside space-y-0.5">
                    {review.challenging.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {review.patterns.length > 0 && (
            <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-bg)]/40 p-5 space-y-1.5">
              <p className="text-xs font-medium text-[var(--sarema-ivory)]">Patterns worth noticing</p>
              {review.patterns.map((p, i) => (
                <p key={i} className="text-xs text-[var(--sarema-ivory-dim)]">
                  {p}
                </p>
              ))}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              onClick={goAdjustPlan}
              className="rounded-full border border-[var(--sarema-gold)]/50 bg-[var(--sarema-gold)]/10 text-[var(--sarema-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold)]/20"
            >
              Adjust next week's plan
            </button>
            <button onClick={() => setReview(null)} className="text-sm text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
