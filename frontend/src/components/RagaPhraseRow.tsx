import { useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import { getRagaLibraryPhrase } from "../services/api";
import { getAudioContext } from "../utils/riyazAudio";
import { createAmbientChain } from "../utils/ambience";
import { loadSample } from "../utils/sampleBank";
import { playHarmoniumNote, resolveHarmoniumSample } from "../utils/harmonium";
import { SWAR_SHORT_MAP } from "../utils/swarShorts";
import type { PhraseNote, PhraseType } from "../types/analysis";

interface Props {
  ragaName: string;
  phraseType: PhraseType;
  label: string;
  tonicHz: number;
}

const NOTE_SECONDS = 0.42;

export default function RagaPhraseRow({ ragaName, phraseType, label, tonicHz }: Props) {
  const [notes, setNotes] = useState<PhraseNote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playingIndex, setPlayingIndex] = useState(-1);
  const [busy, setBusy] = useState(false);
  const timeoutsRef = useRef<number[]>([]);

  const ensureLoaded = async (): Promise<PhraseNote[] | null> => {
    if (notes) return notes;
    setBusy(true);
    setError(null);
    try {
      const phrase = await getRagaLibraryPhrase(ragaName, phraseType);
      setNotes(phrase.notes);
      return phrase.notes;
    } catch {
      setError("Couldn't load this phrase.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const stop = () => {
    timeoutsRef.current.forEach((id) => window.clearTimeout(id));
    timeoutsRef.current = [];
    setPlayingIndex(-1);
  };

  const play = async () => {
    const list = await ensureLoaded();
    if (!list || list.length === 0) return;
    stop();
    const ctx = getAudioContext();
    const outputGain = ctx.createGain();
    outputGain.gain.value = 0.9;
    outputGain.connect(ctx.destination);
    const tone = createAmbientChain(ctx, outputGain, { bassBoostDb: 8, bassBoostFrequency: 180, airBoostDb: -1, reverbMix: 0.12, reverbDecaySeconds: 1.2 });

    const resolved = list.map((n) => {
      const def = SWAR_SHORT_MAP[n.short];
      if (!def) return null;
      const freq = tonicHz * Math.pow(2, def.semitone / 12);
      return resolveHarmoniumSample(freq);
    });
    const files = Array.from(new Set(resolved.filter((r): r is NonNullable<typeof r> => !!r).map((r) => r.file)));
    const buffers = new Map(await Promise.all(files.map(async (f) => [f, await loadSample(ctx, f)] as const)));

    const startTime = ctx.currentTime + 0.1;
    list.forEach((_, i) => {
      const r = resolved[i];
      const onsetTime = startTime + i * NOTE_SECONDS;
      if (r) {
        const buffer = buffers.get(r.file);
        if (buffer) playHarmoniumNote(ctx, tone.input, buffer, onsetTime, r.rate, NOTE_SECONDS * 0.95, 0.6);
      }
      const delayMs = Math.max(0, onsetTime - ctx.currentTime) * 1000;
      timeoutsRef.current.push(window.setTimeout(() => setPlayingIndex(i), delayMs));
    });
    timeoutsRef.current.push(
      window.setTimeout(() => setPlayingIndex(-1), (startTime - ctx.currentTime + list.length * NOTE_SECONDS) * 1000)
    );
  };

  return (
    <div className="mb-2">
      <div className="flex items-center gap-2 mb-1">
        <span className="text-xs text-[var(--sarema-ivory-dim)] w-14 shrink-0">{label}</span>
        <button
          onClick={playingIndex >= 0 ? stop : play}
          disabled={busy}
          className="text-[var(--sarema-gold)] hover:text-[var(--sarema-gold-soft)] disabled:opacity-50"
        >
          {playingIndex >= 0 ? <Square size={14} /> : <Play size={14} />}
        </button>
        {error && <span className="text-xs text-red-400">{error}</span>}
      </div>
      {notes && (
        <div className="flex flex-wrap gap-1">
          {notes.map((n, i) => (
            <span
              key={i}
              className={`px-1.5 py-0.5 rounded text-sm font-mono ${
                i === playingIndex ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]" : "bg-[var(--sarema-surface-2)] text-[var(--sarema-ivory)]"
              }`}
            >
              {SWAR_SHORT_MAP[n.short]?.letter ?? n.sargam}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
