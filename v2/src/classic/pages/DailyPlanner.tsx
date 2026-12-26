import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus, RefreshCw, Scissors, Trash2, X } from "lucide-react";
import { getRagaLibrary } from "../services/api";
import type { RagaLibraryEntry } from "../types/analysis";
import PostSessionReflection from "../components/PostSessionReflection";
import {
  clearPlan,
  emptyManualPlan,
  generatePlan,
  generateRestDayPlan,
  loadTodayPlan,
  savePlan,
  swapItem,
  type Comfort,
  type DailyPlan,
  type PlanItem,
} from "../utils/dailyPlanner";

export default function DailyPlanner() {
  const [plan, setPlan] = useState<DailyPlan | null>(() => loadTodayPlan());
  const [ragas, setRagas] = useState<RagaLibraryEntry[]>([]);
  const [availableMinutes, setAvailableMinutes] = useState(30);
  const [comfort, setComfort] = useState<Comfort>("ok");
  const [ragaName, setRagaName] = useState("");
  const [includeReflection, setIncludeReflection] = useState(true);
  const [manualTitle, setManualTitle] = useState("");
  const [manualMinutes, setManualMinutes] = useState(10);
  const [manualNote, setManualNote] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    getRagaLibrary()
      .then((list) => {
        setRagas(list);
        setRagaName((prev) => prev || list[0]?.name || "");
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load the raga library."));
  }, []);

  const persist = (next: DailyPlan) => {
    setPlan(next);
    savePlan(next);
  };

  const generate = () => {
    persist(generatePlan({ availableMinutes, comfort, ragaName, includeReflection }));
  };

  const startRestDay = () => persist(generateRestDayPlan());
  const startManual = () => persist(emptyManualPlan());

  const updateItems = (items: PlanItem[]) => {
    if (!plan) return;
    persist({ ...plan, items });
  };

  const skipItem = (id: string) => {
    if (!plan) return;
    updateItems(plan.items.map((it) => (it.id === id ? { ...it, status: it.status === "skipped" ? "active" : "skipped" } : it)));
  };

  const shortenItem = (id: string) => {
    if (!plan) return;
    updateItems(plan.items.map((it) => (it.id === id ? { ...it, minutes: Math.max(1, Math.round(it.minutes / 2)) } : it)));
  };

  const resetItemLength = (id: string) => {
    if (!plan) return;
    updateItems(plan.items.map((it) => (it.id === id ? { ...it, minutes: it.defaultMinutes } : it)));
  };

  const swap = (id: string) => {
    if (!plan) return;
    updateItems(plan.items.map((it) => (it.id === id ? swapItem(it, comfort) : it)));
  };

  const removeItem = (id: string) => {
    if (!plan) return;
    updateItems(plan.items.filter((it) => it.id !== id));
  };

  const move = (id: string, dir: -1 | 1) => {
    if (!plan) return;
    const idx = plan.items.findIndex((it) => it.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= plan.items.length) return;
    const items = [...plan.items];
    [items[idx], items[swapIdx]] = [items[swapIdx], items[idx]];
    updateItems(items);
  };

  const addManualItem = () => {
    if (!plan || !manualTitle.trim()) return;
    const item: PlanItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: manualTitle.trim(),
      reason: manualNote.trim() || "Your own plan item — no algorithm involved.",
      minutes: manualMinutes,
      defaultMinutes: manualMinutes,
      status: "active",
      variant: 0,
    };
    updateItems([...plan.items, item]);
    setManualTitle("");
    setManualNote("");
    setManualMinutes(10);
  };

  const totalActiveMinutes = plan?.items.filter((i) => i.status === "active").reduce((s, i) => s + i.minutes, 0) ?? 0;

  return (
    <div className="max-w-3xl mx-auto px-6 py-8 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Daily riyaz planner</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          A plan built from plain rules — your available time, how comfortable you're feeling, and a raga you're
          working on. Nothing here is a requirement: skip, shorten, reorder, or swap anything, or build your own
          manual plan with no automation at all.
        </p>
      </div>

      {loadError && (
        <div className="rounded-lg border border-[var(--sarema-danger)]/50 bg-[var(--sarema-danger)]/10 p-4 text-sm text-[var(--sarema-danger)]">
          {loadError}
        </div>
      )}

      {!plan && (
        <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Available time today (minutes)</label>
              <input
                type="number"
                min={5}
                max={180}
                value={availableMinutes}
                onChange={(e) => setAvailableMinutes(Math.max(5, parseInt(e.target.value, 10) || 5))}
                className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-3 py-2 text-sm text-[var(--sarema-ivory)]"
              />
            </div>
            <div>
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">How are you feeling today?</label>
              <select
                value={comfort}
                onChange={(e) => setComfort(e.target.value as Comfort)}
                className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-3 py-2 text-sm text-[var(--sarema-ivory)]"
              >
                <option value="rusty">A bit rusty — ease back in</option>
                <option value="ok">Pretty normal</option>
                <option value="confident">Feeling solid, ready to push</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Raga you're working on</label>
              <select
                value={ragaName}
                onChange={(e) => setRagaName(e.target.value)}
                className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-3 py-2 text-sm text-[var(--sarema-ivory)]"
              >
                {ragas.map((r) => (
                  <option key={r.name} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--sarema-ivory)] mt-5">
              <input type="checkbox" checked={includeReflection} onChange={(e) => setIncludeReflection(e.target.checked)} className="accent-[var(--sarema-gold)]" />
              Include an end-of-session reflection prompt
            </label>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <button onClick={generate} className="rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)]">
              Generate today's plan
            </button>
            <button onClick={startRestDay} className="rounded-full border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] px-4 py-2 text-sm hover:border-[var(--sarema-gold)]/50 hover:text-[var(--sarema-gold)]">
              Take a rest day instead
            </button>
            <button onClick={startManual} className="rounded-full border border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)] px-4 py-2 text-sm hover:border-[var(--sarema-gold)]/50 hover:text-[var(--sarema-gold)]">
              Build my own plan (no AI)
            </button>
          </div>
        </div>
      )}

      {plan && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--sarema-ivory-dim)]">
              {plan.isRestDay ? "Rest day" : plan.isManual ? "Your manual plan" : `Today's plan — about ${totalActiveMinutes} min active`}
            </p>
            <button
              onClick={() => {
                clearPlan();
                setPlan(null);
              }}
              className="flex items-center gap-1 text-xs text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
            >
              <RefreshCw size={12} /> Start over
            </button>
          </div>

          {plan.items.map((item, idx) => (
            <div
              key={item.id}
              className={`rounded-lg border p-4 space-y-2 ${
                item.status === "skipped" ? "border-[var(--sarema-border)]/50 bg-[var(--sarema-bg)]/20 opacity-50" : "border-[var(--sarema-border)] bg-[var(--sarema-surface)]"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className={`text-sm font-medium text-[var(--sarema-ivory)] ${item.status === "skipped" ? "line-through" : ""}`}>
                  {item.title}
                  {item.minutes > 0 && <span className="text-[var(--sarema-gold)] font-normal"> · {item.minutes} min</span>}
                </h3>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button onClick={() => move(item.id, -1)} disabled={idx === 0} title="Move up" className="p-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)] disabled:opacity-30">
                    <ArrowUp size={13} />
                  </button>
                  <button onClick={() => move(item.id, 1)} disabled={idx === plan.items.length - 1} title="Move down" className="p-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)] disabled:opacity-30">
                    <ArrowDown size={13} />
                  </button>
                  {!plan.isManual && !plan.isRestDay && (
                    <>
                      <button onClick={() => swap(item.id)} title="Swap for an alternative" className="p-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
                        <RefreshCw size={13} />
                      </button>
                      <button
                        onClick={() => (item.minutes === item.defaultMinutes ? shortenItem(item.id) : resetItemLength(item.id))}
                        title={item.minutes === item.defaultMinutes ? "Shorten" : "Reset length"}
                        className="p-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]"
                      >
                        <Scissors size={13} />
                      </button>
                    </>
                  )}
                  {plan.isManual ? (
                    <button onClick={() => removeItem(item.id)} title="Delete" className="p-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-danger)]">
                      <Trash2 size={13} />
                    </button>
                  ) : (
                    <button onClick={() => skipItem(item.id)} title={item.status === "skipped" ? "Un-skip" : "Skip"} className="p-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-gold)]">
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-[var(--sarema-ivory-dim)]/80">{item.reason}</p>
            </div>
          ))}

          {plan.isManual && (
            <div className="rounded-lg border border-dashed border-[var(--sarema-border)] p-4 space-y-2">
              <p className="text-xs text-[var(--sarema-ivory-dim)]">Add a plan item</p>
              <div className="flex flex-wrap gap-2 items-end">
                <input
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="e.g. Teentaal practice"
                  className="flex-1 min-w-[160px] rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-1.5 text-sm text-[var(--sarema-ivory)]"
                />
                <input
                  type="number"
                  min={1}
                  value={manualMinutes}
                  onChange={(e) => setManualMinutes(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-20 rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-1.5 text-sm text-[var(--sarema-ivory)]"
                />
                <input
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  placeholder="Note (optional)"
                  className="flex-1 min-w-[160px] rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-1.5 text-sm text-[var(--sarema-ivory)]"
                />
                <button onClick={addManualItem} className="flex items-center gap-1 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--sarema-gold-soft)]">
                  <Plus size={12} /> Add
                </button>
              </div>
            </div>
          )}

          {!plan.isRestDay && <PostSessionReflection context={`Daily Plan — ${plan.date}`} />}
        </div>
      )}
    </div>
  );
}
