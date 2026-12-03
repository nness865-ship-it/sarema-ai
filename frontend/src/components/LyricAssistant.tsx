import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { generateLyrics, getLyricOptions } from "../services/api";
import type { LyricOptions } from "../types/analysis";

export default function LyricAssistant({ ragaName, onInsert }: { ragaName?: string; onInsert: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<LyricOptions | null>(null);
  const [language, setLanguage] = useState("");
  const [theme, setTheme] = useState("");
  const [lines, setLines] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && !options) {
      getLyricOptions()
        .then((o) => {
          setOptions(o);
          setLanguage(o.languages[0] ?? "");
          setTheme(o.themes[0] ?? "");
        })
        .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load lyric options."));
    }
  }, [open, options]);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      setLines(await generateLyrics(language, theme, ragaName));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't generate lyrics.");
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1 text-xs rounded border border-[var(--sarema-border)] px-2 py-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
      >
        <Sparkles size={12} /> Lyric assistant
      </button>
    );
  }

  return (
    <div className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-2.5 mb-2 text-xs">
      <p className="text-[var(--sarema-ivory-dim)] mb-2">
        Drafts a fresh AI suggestion for you to edit freely — never a real or historical lyric, and never
        attributed to any poet or tradition.
      </p>
      {options && (
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-1.5 py-1 text-[var(--sarema-ivory)]">
            {options.languages.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
          <select value={theme} onChange={(e) => setTheme(e.target.value)} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-1.5 py-1 text-[var(--sarema-ivory)] capitalize">
            {options.themes.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <button onClick={run} disabled={loading} className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-2.5 py-1 font-medium disabled:opacity-50">
            {loading ? "Writing…" : "Generate"}
          </button>
          <button onClick={() => setOpen(false)} className="text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]">
            Close
          </button>
        </div>
      )}
      {error && <p className="text-[var(--sarema-danger)] mb-2">{error}</p>}
      {lines && lines.length > 0 && (
        <div className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] p-2">
          <p className="text-[var(--sarema-gold-soft)] mb-1">AI suggestion — not a real/historical lyric:</p>
          {lines.map((line, i) => (
            <p key={i} className="text-[var(--sarema-ivory)]">{line}</p>
          ))}
          <button
            onClick={() => onInsert(lines.join("\n"))}
            className="mt-1.5 rounded border border-[var(--sarema-border)] px-2 py-1 text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
          >
            Insert into lyrics
          </button>
        </div>
      )}
    </div>
  );
}
