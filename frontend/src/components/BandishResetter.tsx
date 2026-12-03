import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Shuffle } from "lucide-react";
import { getTaals, reimagineBandish } from "../services/api";
import { getAudioContext } from "../utils/riyazAudio";
import { createAmbientChain } from "../utils/ambience";
import { loadSample } from "../utils/sampleBank";
import { playHarmoniumNote, resolveHarmoniumSample } from "../utils/harmonium";
import { NOTE_NAMES, noteNameToHz } from "../utils/pitch";
import { SWAR_SHORT_MAP } from "../utils/swarShorts";
import type { ReimaginedMatra, TaalDef } from "../types/analysis";

const PLACEHOLDER = `A bandish in raga Bhairav, originally Teentaal (16 matras), 1 syllable per matra:
Lyrics: Ja-go Mo-han Pya-a-re Ja-go Mo-han Pya-a-re
Melody: Sa Re_komal Ga Ma Pa Dha_komal Pa Ma Ga Re_komal Sa Re_komal Sa Sa Re_komal Sa
Matra 1 is sam.`;

function roleBadge(role: ReimaginedMatra["role"]): string {
  if (role === "sam") return "X";
  if (role === "taali") return "2";
  if (role === "khali") return "0";
  return "·";
}

function roleStyles(role: ReimaginedMatra["role"]): string {
  if (role === "sam") return "border-[var(--sarema-gold)] text-[var(--sarema-gold)]";
  if (role === "taali") return "border-[var(--sarema-ivory-dim)] text-[var(--sarema-ivory)]";
  if (role === "khali") return "border-[var(--sarema-danger)]/60 text-[var(--sarema-danger)]";
  return "border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)]";
}

export default function BandishResetter() {
  const [taals, setTaals] = useState<TaalDef[]>([]);
  const [targetTaal, setTargetTaal] = useState("");
  const [description, setDescription] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReimaginedMatra[] | null>(null);

  const [note, setNote] = useState("C");
  const [octave, setOctave] = useState(3);
  const [bpm, setBpm] = useState(60);
  const [playing, setPlaying] = useState(false);
  const [currentMatra, setCurrentMatra] = useState(-1);
  const playTimeoutsRef = useRef<number[]>([]);
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => {
    getTaals()
      .then((list) => {
        setTaals(list);
        const rupak = list.find((t) => t.name === "Rupak");
        setTargetTaal((rupak ?? list[0])?.name ?? "");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load taals."));
  }, []);

  useEffect(() => {
    return () => {
      playTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const tonicHz = noteNameToHz(note, octave);
  const matraSeconds = useMemo(() => 60 / bpm, [bpm]);

  const reimagine = async () => {
    if (!description.trim() || !targetTaal || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setPlaying(false);
    try {
      const matras = await reimagineBandish(description, targetTaal);
      setResult(matras);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reach the local model.");
    } finally {
      setLoading(false);
    }
  };

  const stop = () => {
    setPlaying(false);
    setCurrentMatra(-1);
    playTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    playTimeoutsRef.current = [];
  };
  stopRef.current = stop;

  const play = async () => {
    if (!result) return;
    stop();
    const ctx = getAudioContext();
    const outputGain = ctx.createGain();
    outputGain.gain.value = 0.9;
    outputGain.connect(ctx.destination);
    const tone = createAmbientChain(ctx, outputGain, {
      bassBoostDb: 8,
      bassBoostFrequency: 180,
      airBoostDb: -1,
      reverbMix: 0.12,
      reverbDecaySeconds: 1.2,
    });

    // Each matra may hold more than one note sharing its duration.
    const resolvedPerMatra = result.map((m) =>
      m.notes.map((n) => {
        const def = n.swar ? SWAR_SHORT_MAP[n.swar] : null;
        if (!def) return null;
        const freq = tonicHz * Math.pow(2, def.semitone / 12);
        return resolveHarmoniumSample(freq);
      })
    );
    const uniqueFiles = Array.from(new Set(resolvedPerMatra.flat().filter((r): r is NonNullable<typeof r> => !!r).map((r) => r.file)));
    const buffers = new Map(await Promise.all(uniqueFiles.map(async (f) => [f, await loadSample(ctx, f)] as const)));

    setPlaying(true);
    let startTime = ctx.currentTime + 0.15;
    resolvedPerMatra.forEach((strokes, mi) => {
      const strokeSeconds = matraSeconds / strokes.length;
      strokes.forEach((r, si) => {
        if (!r) return;
        const buffer = buffers.get(r.file);
        if (buffer) playHarmoniumNote(ctx, tone.input, buffer, startTime + si * strokeSeconds, r.rate, strokeSeconds * 0.95, 0.55);
      });
      const delayMs = Math.max(0, startTime - ctx.currentTime) * 1000;
      playTimeoutsRef.current.push(window.setTimeout(() => setCurrentMatra(mi), delayMs));
      startTime += matraSeconds;
    });
    playTimeoutsRef.current.push(
      window.setTimeout(() => {
        setPlaying(false);
        setCurrentMatra(-1);
      }, Math.max(0, startTime - ctx.currentTime) * 1000)
    );
  };

  return (
    <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5">
      <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--sarema-ivory)] mb-1">
        <Shuffle size={15} className="text-[var(--sarema-gold)]" /> Reimagine in a New Taal
      </h3>
      <p className="text-xs text-[var(--sarema-ivory-dim)]/70 mb-4">
        Describe a bandish you know — its lyrics, melody (as swar names), and original taal — and the local Guru
        re-sets it into a different taal (real "taal parivartan"), fitting the words and notes to the new cycle. This
        doesn't know any specific traditional bandish's actual melody itself — it only works with what you give it, so
        be as specific as you can. It's a genuinely creative task for a local model, so review the result; it won't
        always be perfect.
      </p>

      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder={PLACEHOLDER}
        rows={5}
        className="w-full rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2.5 py-2 text-sm text-[var(--sarema-ivory)] font-mono mb-3"
      />

      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div>
          <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Target taal</label>
          <select
            value={targetTaal}
            onChange={(e) => setTargetTaal(e.target.value)}
            className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
          >
            {taals.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name} ({t.matras} matras)
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={reimagine}
          disabled={!description.trim() || loading}
          className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)] disabled:opacity-50"
        >
          <Shuffle size={14} /> {loading ? "Reimagining…" : "Reimagine"}
        </button>
      </div>

      {error && <p className="text-[11px] text-[var(--sarema-danger)] mb-3">{error}</p>}

      {result && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 p-3 rounded-lg bg-[var(--sarema-bg)]/40 border border-[var(--sarema-border)]">
            {result.map((m, mi) => {
              const isCurrent = playing && currentMatra === mi;
              return (
                <div
                  key={mi}
                  title={`Matra ${mi + 1}`}
                  className={`relative flex flex-col items-center justify-center min-w-[3.25rem] min-h-[4rem] rounded-lg border-2 p-1 transition-all ${roleStyles(
                    m.role
                  )} ${isCurrent ? "bg-[var(--sarema-gold)]/20 border-[var(--sarema-gold)] scale-105" : "bg-[var(--sarema-surface-2)]"}`}
                >
                  <span
                    className={`absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center border bg-[var(--sarema-surface)] border-[var(--sarema-border)] text-[var(--sarema-ivory-dim)]`}
                  >
                    {roleBadge(m.role)}
                  </span>
                  <span className="text-[10px] opacity-70 tabular-nums mb-0.5">{mi + 1}</span>
                  <div className="flex flex-wrap items-center justify-center gap-0.5 max-w-[4.5rem]">
                    {m.notes.map((n, ni) => (
                      <div key={ni} className="flex flex-col items-center">
                        <span className="text-xs font-semibold font-mono text-[var(--sarema-ivory)]">
                          {n.swar ? SWAR_SHORT_MAP[n.swar]?.sargam ?? n.swar : "—"}
                        </span>
                        {n.syllable && <span className="text-[9px] text-[var(--sarema-gold-soft)] italic">{n.syllable}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Your Sa</label>
              <select
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
              >
                {NOTE_NAMES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Octave</label>
              <select
                value={octave}
                onChange={(e) => setOctave(parseInt(e.target.value, 10))}
                className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
              >
                {[2, 3, 4].map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-[10rem]">
              <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Tempo — {bpm} matras/min</label>
              <input
                type="range"
                min={30}
                max={160}
                step={1}
                value={bpm}
                onChange={(e) => setBpm(parseInt(e.target.value, 10))}
                className="w-full accent-[var(--sarema-gold)]"
              />
            </div>
            <button
              onClick={() => (playing ? stop() : play())}
              className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-4 py-2 text-sm font-medium hover:bg-[var(--sarema-gold-soft)]"
            >
              {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Stop" : "Play"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
