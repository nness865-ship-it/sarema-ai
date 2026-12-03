import { useEffect, useRef, useState } from "react";
import { BookOpen, CheckCircle2, Play, Wrench, X } from "lucide-react";
import { getLesson, getLessons, getRagaLibraryPhrase } from "../services/api";
import { getAudioContext } from "../utils/riyazAudio";
import { createAmbientChain } from "../utils/ambience";
import { loadSample } from "../utils/sampleBank";
import { playHarmoniumNote, resolveHarmoniumSample } from "../utils/harmonium";
import { noteNameToHz } from "../utils/pitch";
import { setPendingGuruPrompt } from "../utils/pendingGuruPrompt";
import FlagErrorButton from "../components/FlagErrorButton";
import type { Lesson, LessonSummary } from "../types/analysis";

const CURRENT_LESSON_KEY = "sarema:current_lesson_id";
const COMPLETED_KEY = "sarema:lessons_completed";

function loadCompleted(): string[] {
  try {
    const raw = localStorage.getItem(COMPLETED_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function markCompleted(id: string) {
  try {
    const current = loadCompleted();
    if (!current.includes(id)) localStorage.setItem(COMPLETED_KEY, JSON.stringify([...current, id]));
  } catch {
    // best-effort only
  }
}

export default function LessonsPage() {
  const [summaries, setSummaries] = useState<LessonSummary[]>([]);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [completed, setCompleted] = useState<string[]>(() => loadCompleted());
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const playTimeoutsRef = useRef<number[]>([]);
  const [playingIdx, setPlayingIdx] = useState(-1);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    getLessons()
      .then((list) => {
        setSummaries(list);
        const resumeId = localStorage.getItem(CURRENT_LESSON_KEY);
        const initial = resumeId && list.some((l) => l.id === resumeId) ? resumeId : list[0]?.id;
        if (initial) openLesson(initial);
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load the lessons."));
    return () => playTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openLesson = (id: string) => {
    setSelectedOption(null);
    setPlayingIdx(-1);
    try {
      localStorage.setItem(CURRENT_LESSON_KEY, id);
    } catch {
      // best-effort only
    }
    getLesson(id).then(setLesson);
  };

  const playPhrase = async () => {
    if (!lesson?.phrase_type || !lesson.raga_name) return;
    const phrase = await getRagaLibraryPhrase(lesson.raga_name, lesson.phrase_type);

    playTimeoutsRef.current.forEach((id) => window.clearTimeout(id));
    playTimeoutsRef.current = [];
    const ctx = getAudioContext();
    const outputGain = ctx.createGain();
    outputGain.gain.value = 0.9;
    outputGain.connect(ctx.destination);
    const tone = createAmbientChain(ctx, outputGain, { bassBoostDb: 8, bassBoostFrequency: 180, airBoostDb: -1, reverbMix: 0.12, reverbDecaySeconds: 1.2 });

    const tonicHz = noteNameToHz("C", 3);
    const freqs = phrase.notes.map((n) => tonicHz * Math.pow(2, n.semitone / 12));
    const resolved = freqs.map(resolveHarmoniumSample);
    const uniqueFiles = Array.from(new Set(resolved.map((r) => r.file)));
    const buffers = new Map(await Promise.all(uniqueFiles.map(async (f) => [f, await loadSample(ctx, f)] as const)));

    const NOTE_DURATION_S = 0.55;
    const NOTE_GAP_S = 0.1;
    const step = NOTE_DURATION_S + NOTE_GAP_S;
    let startTime = ctx.currentTime + 0.1;
    resolved.forEach((r, i) => {
      const buffer = buffers.get(r.file);
      if (buffer) playHarmoniumNote(ctx, tone.input, buffer, startTime, r.rate, NOTE_DURATION_S, 0.55);
      const delayMs = Math.max(0, startTime - ctx.currentTime) * 1000;
      playTimeoutsRef.current.push(window.setTimeout(() => setPlayingIdx(i), delayMs));
      startTime += step;
    });
    playTimeoutsRef.current.push(window.setTimeout(() => setPlayingIdx(-1), Math.max(0, startTime - ctx.currentTime) * 1000));
  };

  const launchPracticeTask = () => {
    if (!lesson) return;
    if (lesson.practice_task.guru_prompt) setPendingGuruPrompt(lesson.practice_task.guru_prompt);
    window.dispatchEvent(new CustomEvent("sarema:navigate", { detail: { view: lesson.practice_task.target_view } }));
  };

  const answerSelfCheck = (idx: number) => {
    if (!lesson) return;
    setSelectedOption(idx);
    if (idx === lesson.self_check.correct_index) {
      markCompleted(lesson.id);
      setCompleted(loadCompleted());
    }
  };

  const [phraseNotes, setPhraseNotes] = useState<{ sargam: string }[] | null>(null);
  useEffect(() => {
    setPhraseNotes(null);
    if (!lesson?.raga_name || !lesson.phrase_type) return;
    getRagaLibraryPhrase(lesson.raga_name, lesson.phrase_type).then((p) => setPhraseNotes(p.notes));
  }, [lesson?.id, lesson?.raga_name, lesson?.phrase_type]);

  return (
    <div className="max-w-5xl mx-auto px-6 py-8 space-y-5">
      {loadError && (
        <div className="rounded-lg border border-[var(--sarema-danger)]/50 bg-[var(--sarema-danger)]/10 p-4 text-sm text-[var(--sarema-danger)]">
          {loadError}
        </div>
      )}
      <div className="grid md:grid-cols-[220px_1fr] gap-6">
      <aside className="space-y-1">
        <p className="text-xs text-[var(--sarema-ivory-dim)] mb-2">
          A suggested order, but every lesson is open to jump to directly — browse freely.
        </p>
        {summaries.map((s, i) => (
          <button
            key={s.id}
            onClick={() => openLesson(s.id)}
            className={`w-full text-left flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors ${
              lesson?.id === s.id
                ? "bg-[var(--sarema-gold)]/15 text-[var(--sarema-gold)] border border-[var(--sarema-gold)]/30"
                : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)] border border-transparent"
            }`}
          >
            {completed.includes(s.id) ? (
              <CheckCircle2 size={14} className="text-[var(--sarema-gold)] shrink-0" />
            ) : (
              <span className="w-3.5 text-center text-[10px] text-[var(--sarema-ivory-dim)]/60 shrink-0">{i + 1}</span>
            )}
            <span className="truncate">{s.title}</span>
          </button>
        ))}
      </aside>

      {lesson && (
        <div className="space-y-5">
          <div>
            <h1 className="text-xl font-semibold text-[var(--sarema-ivory)] flex items-center gap-2">
              <BookOpen size={18} className="text-[var(--sarema-gold)]" /> {lesson.title}
            </h1>
            <p className="text-sm text-[var(--sarema-gold-soft)] mt-1">Objective: {lesson.objective}</p>
          </div>

          <p className="text-sm text-[var(--sarema-ivory)] leading-relaxed">{lesson.explanation}</p>

          <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4 space-y-2">
            <p className="text-xs font-medium text-[var(--sarema-ivory)]">Facts, with sources</p>
            {lesson.facts.map((f, i) => (
              <p key={i} className="text-xs text-[var(--sarema-ivory-dim)]">
                {f.claim} <span className="text-[var(--sarema-ivory-dim)]/50">— {f.provenance}</span>
              </p>
            ))}
          </div>

          <div className="rounded-lg border border-dashed border-[var(--sarema-border)] bg-[var(--sarema-bg)]/30 p-4">
            <p className="text-xs font-medium text-[var(--sarema-gold-soft)] mb-1">Teaching note (interpretation, not settled fact)</p>
            <p className="text-xs text-[var(--sarema-ivory-dim)]">{lesson.teaching_note}</p>
          </div>

          {phraseNotes && (
            <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4 space-y-2">
              <p className="text-xs font-medium text-[var(--sarema-ivory)]">Notation and audio example</p>
              <div className="flex flex-wrap items-center gap-1.5">
                {phraseNotes.map((n, i) => (
                  <span
                    key={i}
                    className={`px-2.5 py-1.5 rounded-md border text-sm font-semibold font-mono ${
                      playingIdx === i ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] border-[var(--sarema-gold)]" : "border-[var(--sarema-border)] text-[var(--sarema-ivory)]"
                    }`}
                  >
                    {n.sargam}
                  </span>
                ))}
              </div>
              <button onClick={playPhrase} className="flex items-center gap-2 rounded-full bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--sarema-gold-soft)]">
                <Play size={12} /> Play
              </button>
            </div>
          )}

          <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4 space-y-2">
            <p className="text-xs font-medium text-[var(--sarema-ivory)]">Practice task</p>
            <p className="text-xs text-[var(--sarema-ivory-dim)]">{lesson.practice_task.instructions}</p>
            <button onClick={launchPracticeTask} className="flex items-center gap-2 rounded-full border border-[var(--sarema-gold)]/50 bg-[var(--sarema-gold)]/10 text-[var(--sarema-gold)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--sarema-gold)]/20">
              <Wrench size={12} /> {lesson.practice_task.label}
            </button>
            <p className="text-[10px] text-[var(--sarema-ivory-dim)]/60">You'll come right back here — this lesson stays open.</p>
          </div>

          <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4 space-y-2">
            <p className="text-xs font-medium text-[var(--sarema-ivory)]">Self-check</p>
            <p className="text-sm text-[var(--sarema-ivory)]">{lesson.self_check.question}</p>
            <div className="space-y-1.5">
              {lesson.self_check.options.map((opt, i) => {
                const isSelected = selectedOption === i;
                const isCorrect = i === lesson.self_check.correct_index;
                let style = "border-[var(--sarema-border)] text-[var(--sarema-ivory)]";
                if (selectedOption !== null && isCorrect) style = "border-[var(--sarema-gold)] bg-[var(--sarema-gold)]/10 text-[var(--sarema-gold)]";
                else if (isSelected && !isCorrect) style = "border-[var(--sarema-danger)] bg-[var(--sarema-danger)]/10 text-[var(--sarema-danger)]";
                return (
                  <button
                    key={i}
                    onClick={() => answerSelfCheck(i)}
                    disabled={selectedOption !== null}
                    className={`w-full flex items-center justify-between gap-2 text-left px-3 py-2 rounded-md border text-xs ${style} disabled:cursor-default`}
                  >
                    <span>{opt}</span>
                    {selectedOption !== null && isCorrect && <CheckCircle2 size={14} className="shrink-0" />}
                    {selectedOption !== null && isSelected && !isCorrect && <X size={14} className="shrink-0" />}
                  </button>
                );
              })}
            </div>
            {selectedOption !== null && <p className="text-xs text-[var(--sarema-ivory-dim)]">{lesson.self_check.explanation}</p>}
          </div>

          <FlagErrorButton contentType="lesson" contentId={lesson.id} />
        </div>
      )}
      </div>
    </div>
  );
}
