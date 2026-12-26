import { useEffect, useState } from "react";
import { getForms, getTaals } from "../services/api";
import FlagErrorButton from "../components/FlagErrorButton";
import type { FormEntry, TaalDef } from "../types/analysis";

function TaalCard({ taal }: { taal: TaalDef }) {
  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-[var(--sarema-ivory)]">{taal.name}</h3>
        <span className="text-xs text-[var(--sarema-gold-soft)]">{taal.matras} matras</span>
      </div>
      <p className="text-xs text-[var(--sarema-ivory-dim)]">
        Vibhags: {taal.vibhags.join(" + ")} · Taali on beat{taal.taali.length === 1 ? "" : "s"} {taal.taali.join(", ")} · Khali on
        beat{taal.khali.length === 1 ? "" : "s"} {taal.khali.join(", ")}
      </p>
      {taal.bols && (
        <p className="text-xs text-[var(--sarema-ivory-dim)]/80 font-mono">
          {taal.bols.map((b, i) => (
            <span key={i} className={taal.taali.includes(i + 1) ? "text-[var(--sarema-gold)]" : taal.khali.includes(i + 1) ? "italic text-[var(--sarema-ivory-dim)]/50" : ""}>
              {b}
              {i < taal.bols!.length - 1 ? " " : ""}
            </span>
          ))}
        </p>
      )}
      <FlagErrorButton contentType="taal" contentId={taal.name} />
    </div>
  );
}

export default function ReferenceLibrary() {
  const [tab, setTab] = useState<"taals" | "forms">("taals");
  const [taals, setTaals] = useState<TaalDef[]>([]);
  const [forms, setForms] = useState<FormEntry[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    getTaals()
      .then(setTaals)
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load the reference library."));
    getForms()
      .then(setForms)
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load the reference library."));
  }, []);

  return (
    <div className="max-w-3xl mx-auto px-6 py-8 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Reference Library</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          Quick lookups, independent of any course or lesson — browse taal structures or short, sourced histories of
          the major performance forms. (Raga profiles and the term glossary have their own pages in the main nav.)
        </p>
      </div>

      {loadError && (
        <div className="rounded-lg border border-[var(--sarema-danger)]/50 bg-[var(--sarema-danger)]/10 p-4 text-sm text-[var(--sarema-danger)]">
          {loadError}
        </div>
      )}

      <div className="flex gap-1 bg-[var(--sarema-surface)] border border-[var(--sarema-border)] rounded-full p-1 w-fit max-w-full overflow-x-auto">
        <button
          onClick={() => setTab("taals")}
          className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
            tab === "taals" ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
          }`}
        >
          Taal profiles
        </button>
        <button
          onClick={() => setTab("forms")}
          className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors ${
            tab === "forms" ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
          }`}
        >
          Forms (khayal, dhrupad, thumri, tappa…)
        </button>
      </div>

      {tab === "taals" && (
        <div className="grid sm:grid-cols-2 gap-3">
          {taals.map((t) => (
            <TaalCard key={t.name} taal={t} />
          ))}
        </div>
      )}

      {tab === "forms" && (
        <div className="space-y-3">
          {forms.map((f) => (
            <div key={f.heading} className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4 space-y-1.5">
              <h3 className="text-sm font-medium text-[var(--sarema-ivory)]">{f.heading}</h3>
              <p className="text-xs text-[var(--sarema-ivory-dim)] leading-relaxed">{f.text}</p>
              <FlagErrorButton contentType="reference" contentId={f.heading} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
