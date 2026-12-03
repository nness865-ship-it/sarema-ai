import { useEffect, useMemo, useState } from "react";
import { BookmarkPlus, Search } from "lucide-react";
import { getRagaLibrary, getRagaLibraryPhrase } from "../services/api";
import { NOTE_NAMES, noteNameToHz } from "../utils/pitch";
import { SWAR_SHORT_MAP } from "../utils/swarShorts";
import { addSrsItem, loadSrsItems } from "../utils/spacedRepetition";
import RagaPhraseRow from "../components/RagaPhraseRow";
import GlossaryTerm from "../components/GlossaryTerm";
import FlagErrorButton from "../components/FlagErrorButton";
import type { RagaLibraryEntry } from "../types/analysis";

const TIME_LABELS: Record<string, string> = {
  morning: "Morning",
  late_morning: "Late morning",
  afternoon: "Afternoon",
  dusk: "Dusk",
  evening: "Evening",
  night: "Night",
  late_night: "Late night",
};

/** Ch.25: maps the current local hour to the traditional samay buckets it
 * overlaps with, for a gentle "ragas associated with now" suggestion —
 * never a filter, never a restriction, just a nudge shown alongside the
 * full, always-browsable list. */
function currentTimeBuckets(): string[] {
  const h = new Date().getHours();
  if (h >= 4 && h < 7) return ["morning"];
  if (h >= 7 && h < 10) return ["morning", "late_morning"];
  if (h >= 10 && h < 13) return ["late_morning"];
  if (h >= 13 && h < 16) return ["afternoon"];
  if (h >= 16 && h < 18) return ["dusk"];
  if (h >= 18 && h < 21) return ["evening"];
  if (h >= 21 && h < 24) return ["night"];
  return ["late_night"];
}

function RagaDetail({ raga, tonicHz }: { raga: RagaLibraryEntry; tonicHz: number }) {
  const [queued, setQueued] = useState(() => loadSrsItems().some((i) => i.id === `pakad:${raga.name}`));

  const addPakadToReview = async () => {
    const phrase = await getRagaLibraryPhrase(raga.name, "pakad");
    const text = phrase.notes.map((n) => SWAR_SHORT_MAP[n.short]?.letter ?? n.sargam).join(" ");
    addSrsItem("pakad", raga.name, `${raga.name} pakad`, `What's the pakad for ${raga.name}?`, text);
    setQueued(true);
  };

  return (
    <div className="mt-3 pt-3 border-t border-[var(--sarema-border)]">
      <p className="text-xs text-[var(--sarema-ivory-dim)] mb-2">
        <GlossaryTerm term="Vadi">Vadi</GlossaryTerm>: <span className="text-[var(--sarema-gold-soft)]">{raga.vadi?.display ?? "—"}</span> ·{" "}
        <GlossaryTerm term="Samvadi">Samvadi</GlossaryTerm>: <span className="text-[var(--sarema-gold-soft)]">{raga.samvadi?.display ?? "—"}</span>
        {raga.varjit.length > 0 && (
          <>
            {" "}
            · Varjit (dropped): <span className="text-[var(--sarema-gold-soft)]">{raga.varjit.map((v) => v.display).join(", ")}</span>
          </>
        )}
        {raga.time_of_day && (
          <>
            {" "}
            · Traditional time: <span className="text-[var(--sarema-gold-soft)]">{TIME_LABELS[raga.time_of_day] ?? raga.time_of_day}</span>
          </>
        )}
        {raga.season && (
          <>
            {" "}
            · Season: <span className="text-[var(--sarema-gold-soft)]">{raga.season}</span>
          </>
        )}
      </p>
      {raga.notes && <p className="text-xs text-[var(--sarema-ivory-dim)]/80 mb-3">{raga.notes}</p>}
      <RagaPhraseRow ragaName={raga.name} phraseType="aroh" label="Aroh" tonicHz={tonicHz} />
      <RagaPhraseRow ragaName={raga.name} phraseType="avroh" label="Avroh" tonicHz={tonicHz} />
      <RagaPhraseRow ragaName={raga.name} phraseType="pakad" label="Pakad" tonicHz={tonicHz} />
      <button
        disabled={queued}
        onClick={addPakadToReview}
        className="flex items-center gap-1 text-xs rounded border border-[var(--sarema-border)] px-2 py-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)] disabled:opacity-40 mb-2"
      >
        <BookmarkPlus size={12} /> {queued ? "In review queue" : "Add pakad to review"}
      </button>
      <RagaPhraseRow ragaName={raga.name} phraseType="taan" label="Alankar" tonicHz={tonicHz} />
      <div className="mt-2">
        <FlagErrorButton contentType="raga" contentId={raga.name} />
      </div>
    </div>
  );
}

export default function RagaLibraryPage() {
  const [ragas, setRagas] = useState<RagaLibraryEntry[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [compareWith, setCompareWith] = useState<string | null>(null);
  const [note, setNote] = useState("C");
  const [octave, setOctave] = useState(3);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    getRagaLibrary()
      .then(setRagas)
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load the raga library."));
  }, []);

  const tonicHz = noteNameToHz(note, octave);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ragas;
    return ragas.filter((r) => r.name.toLowerCase().includes(q) || r.thaat.toLowerCase().includes(q));
  }, [ragas, query]);

  const selectedRaga = ragas.find((r) => r.name === selected) ?? null;
  const compareRaga = ragas.find((r) => r.name === compareWith) ?? null;

  const nowBuckets = useMemo(() => currentTimeBuckets(), []);
  const nowRagas = useMemo(() => ragas.filter((r) => nowBuckets.includes(r.time_of_day)), [ragas, nowBuckets]);

  return (
    <div className="max-w-3xl mx-auto px-6 py-8 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Raga Library</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          Searchable raga profiles — thaat, vadi/samvadi, aroh/avroh, pakad, and a generated alankar — from a
          16-raga textbook (Bhatkhande-system) reference set, the same one the raga-identification matcher uses. A
          scale alone never defines a raga's identity; identity lives in phrase behavior, emphasis, and movement, so
          listen to the pakad, not just the note list. Compare two ragas side by side to hear what actually tells
          them apart.
        </p>
        <p className="text-xs text-[var(--sarema-ivory-dim)]/80 mt-2">
          These profiles reflect one widely-taught (Bhatkhande-system) convention — different gharanas and teaching
          lineages render the same raga differently, and this isn't presented as the single correct version. This
          app currently covers Hindustani classical music only; Carnatic, folk, and other traditions aren't in
          scope yet.
        </p>
      </div>

      {loadError && (
        <div className="rounded-lg border border-[var(--sarema-danger)]/50 bg-[var(--sarema-danger)]/10 p-4 text-sm text-[var(--sarema-danger)]">
          {loadError}
        </div>
      )}

      {nowRagas.length > 0 && (
        <div className="rounded-lg border border-[var(--sarema-gold)]/40 bg-[var(--sarema-gold)]/10 px-4 py-3 text-xs text-[var(--sarema-gold-soft)]">
          Gentle suggestion, not a rule: by Bhatkhande's traditional time theory, {nowRagas.map((r) => r.name).join(", ")}{" "}
          {nowRagas.length === 1 ? "is" : "are"} associated with around now. Every raga below stays just as playable
          any time.
        </div>
      )}

      <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <div className="flex-1 min-w-[12rem]">
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Search by raga or thaat</label>
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--sarema-ivory-dim)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Yaman, Kafi, Bhairav…"
                className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] pl-8 pr-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Your Sa</label>
            <select value={note} onChange={(e) => setNote(e.target.value)} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]">
              {NOTE_NAMES.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Octave</label>
            <select value={octave} onChange={(e) => setOctave(parseInt(e.target.value, 10))} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]">
              {[2, 3, 4].map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="divide-y divide-[var(--sarema-border)]">
          {filtered.map((r) => (
            <div key={r.name} className="py-2.5">
              <button onClick={() => setSelected(selected === r.name ? null : r.name)} className="w-full flex items-center justify-between text-left">
                <span className="text-sm text-[var(--sarema-ivory)]">{r.name}</span>
                <span className="text-xs text-[var(--sarema-ivory-dim)]">{r.thaat} thaat · {r.jati}</span>
              </button>
              {selected === r.name && <RagaDetail raga={r} tonicHz={tonicHz} />}
            </div>
          ))}
          {filtered.length === 0 && <p className="text-sm text-[var(--sarema-ivory-dim)] py-4">No raga matches that search.</p>}
        </div>
      </div>

      {selectedRaga && (
        <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Compare {selectedRaga.name} against…</label>
          <select
            value={compareWith ?? ""}
            onChange={(e) => setCompareWith(e.target.value || null)}
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)] mb-3"
          >
            <option value="">Choose a raga to compare…</option>
            {ragas.filter((r) => r.name !== selectedRaga.name).map((r) => (
              <option key={r.name} value={r.name}>{r.name}</option>
            ))}
          </select>
          {compareRaga && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <h4 className="text-sm text-[var(--sarema-gold)] mb-1">{selectedRaga.name}</h4>
                <RagaDetail raga={selectedRaga} tonicHz={tonicHz} />
              </div>
              <div>
                <h4 className="text-sm text-[var(--sarema-gold)] mb-1">{compareRaga.name}</h4>
                <RagaDetail raga={compareRaga} tonicHz={tonicHz} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
