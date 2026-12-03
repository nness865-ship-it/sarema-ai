import { useMemo, useState } from "react";
import { Ear, Volume2 } from "lucide-react";
import { SWAR_SHORT_DEFS } from "../utils/swarShorts";
import { NOTE_NAMES, noteNameToHz } from "../utils/pitch";
import { playSemitoneSequence } from "../utils/earTrainingAudio";

type Mode = "interval" | "tonic_memory";

function randomInt(n: number): number {
  return Math.floor(Math.random() * n);
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

interface IntervalQuestion {
  kind: "interval";
  targetSemitone: number;
  choices: number[]; // semitone offsets 0-11
}

interface TonicMemoryQuestion {
  kind: "tonic_memory";
  distractor: number[];
  choices: number[]; // semitone offsets, one of which is 0 (the real Sa)
  correctIndex: number;
}

type Question = IntervalQuestion | TonicMemoryQuestion;

function swarName(semitone: number): string {
  const def = SWAR_SHORT_DEFS.find((d) => d.semitone === semitone);
  return def?.display ?? "?";
}

function buildIntervalQuestion(difficulty: number): IntervalQuestion {
  const targetSemitone = randomInt(12);
  const others = shuffle(Array.from({ length: 12 }, (_, i) => i).filter((s) => s !== targetSemitone)).slice(0, difficulty - 1);
  const choices = shuffle([targetSemitone, ...others]);
  return { kind: "interval", targetSemitone, choices };
}

function buildTonicMemoryQuestion(distractorLength: number): TonicMemoryQuestion {
  const distractor = Array.from({ length: distractorLength }, () => randomInt(12) - 4);
  const decoys = shuffle([-3, -2, -1, 1, 2, 3].filter((d) => d !== 0)).slice(0, 2);
  const choiceValues = shuffle([0, ...decoys]);
  return { kind: "tonic_memory", distractor, choices: choiceValues, correctIndex: choiceValues.indexOf(0) };
}

export default function EarTrainingPage() {
  const [note, setNote] = useState("C");
  const [octave, setOctave] = useState(3);
  const [mode, setMode] = useState<Mode>("interval");
  const [difficulty, setDifficulty] = useState(4);
  const [question, setQuestion] = useState<Question | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [score, setScore] = useState({ correct: 0, total: 0 });

  const tonicHz = noteNameToHz(note, octave);

  const newQuestion = () => {
    setPicked(null);
    const q = mode === "interval" ? buildIntervalQuestion(difficulty) : buildTonicMemoryQuestion(difficulty);
    setQuestion(q);
    return q;
  };

  const play = async (q: Question) => {
    setPlaying(true);
    if (q.kind === "interval") {
      await playSemitoneSequence(tonicHz, [0, q.targetSemitone]);
    } else {
      // Sa, then the distractor melody, then each numbered candidate note
      // in order — the learner picks which candidate matched the Sa they
      // heard before the distraction.
      await playSemitoneSequence(tonicHz, [0, ...q.distractor, ...q.choices]);
    }
    setPlaying(false);
  };

  const playChoice = async (value: number) => {
    setPlaying(true);
    await playSemitoneSequence(tonicHz, [value]);
    setPlaying(false);
  };

  const start = async () => {
    const q = newQuestion();
    await play(q);
  };

  const choose = (index: number, value: number) => {
    if (picked !== null || !question) return;
    setPicked(index);
    const isCorrect = question.kind === "interval" ? value === question.targetSemitone : index === question.correctIndex;
    setScore((s) => ({ correct: s.correct + (isCorrect ? 1 : 0), total: s.total + 1 }));
  };

  const feedback = useMemo(() => {
    if (!question || picked === null) return null;
    if (question.kind === "interval") {
      const guessed = question.choices[picked];
      if (guessed === question.targetSemitone) return `Correct — that was ${swarName(question.targetSemitone)}.`;
      const distance = Math.abs(guessed - question.targetSemitone);
      return `Not quite. That was ${swarName(question.targetSemitone)}, not ${swarName(guessed)} — ${distance} semitone${distance === 1 ? "" : "s"} off.`;
    }
    if (picked === question.correctIndex) return "Correct — that was the original Sa.";
    const guessedOffset = question.choices[picked];
    return `Not quite. The original Sa was option ${question.correctIndex + 1}; you picked a note ${Math.abs(guessedOffset)} semitone${Math.abs(guessedOffset) === 1 ? "" : "s"} ${guessedOffset > 0 ? "above" : "below"} it.`;
  }, [question, picked]);

  return (
    <div className="max-w-2xl mx-auto px-6 py-8 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Ear Training Lab</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          Progressive listening exercises against your chosen Sa, played on the real harmonium samples. Replay
          anything, adjust difficulty, and get the specific right answer on a miss — never just "wrong."
        </p>
      </div>

      <div className="rounded-lg border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-4">
        <div className="flex flex-wrap items-end gap-3 mb-3">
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
          <div>
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">Exercise</label>
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as Mode);
                setQuestion(null);
                setDifficulty(e.target.value === "interval" ? 4 : 4);
              }}
              className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]"
            >
              <option value="interval">Interval recognition (relative to Sa)</option>
              <option value="tonic_memory">Tonic memory after a distraction</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-[var(--sarema-ivory-dim)] block mb-1">
              {mode === "interval" ? "Choices" : "Distractor length"}
            </label>
            <select value={difficulty} onChange={(e) => setDifficulty(parseInt(e.target.value, 10))} className="rounded border border-[var(--sarema-border)] bg-[var(--sarema-surface-2)] px-2 py-1.5 text-sm text-[var(--sarema-ivory)]">
              {(mode === "interval" ? [4, 7, 12] : [2, 4, 6]).map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>

        <p className="text-xs text-[var(--sarema-ivory-dim)] mb-3">
          {mode === "interval"
            ? "Sa plays first, then one note. Pick which swara that note was, relative to Sa."
            : "Sa plays, then a short distractor melody. Pick which of the following notes was the original Sa."}
        </p>

        {!question ? (
          <button onClick={start} className="flex items-center gap-1.5 rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium">
            <Ear size={14} /> Start
          </button>
        ) : (
          <>
            <button
              onClick={() => play(question)}
              disabled={playing}
              className="flex items-center gap-1.5 rounded border border-[var(--sarema-border)] px-3 py-1.5 text-sm text-[var(--sarema-ivory)] hover:bg-[var(--sarema-border)] disabled:opacity-50 mb-3"
            >
              <Volume2 size={14} /> {playing ? "Playing…" : "Replay"}
            </button>

            <div className="flex flex-wrap gap-2 mb-3">
              {question.kind === "interval"
                ? question.choices.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => choose(i, s)}
                      disabled={picked !== null}
                      className={`rounded border px-3 py-1.5 text-sm disabled:opacity-70 ${
                        picked === i
                          ? s === question.targetSemitone
                            ? "border-emerald-400 text-emerald-400"
                            : "border-red-400 text-red-400"
                          : picked !== null && s === question.targetSemitone
                          ? "border-emerald-400 text-emerald-400"
                          : "border-[var(--sarema-border)] text-[var(--sarema-ivory)]"
                      }`}
                    >
                      {swarName(s)}
                    </button>
                  ))
                : question.choices.map((value, i) => (
                    <div key={i} className="flex flex-col items-center gap-1">
                      <button
                        onClick={() => choose(i, value)}
                        disabled={picked !== null || playing}
                        className={`rounded border px-3 py-1.5 text-sm disabled:opacity-70 ${
                          picked === i
                            ? i === question.correctIndex
                              ? "border-emerald-400 text-emerald-400"
                              : "border-red-400 text-red-400"
                            : picked !== null && i === question.correctIndex
                            ? "border-emerald-400 text-emerald-400"
                            : "border-[var(--sarema-border)] text-[var(--sarema-ivory)]"
                        }`}
                      >
                        Option {i + 1}
                      </button>
                      <button
                        onClick={() => playChoice(value)}
                        disabled={playing}
                        title="Replay this option"
                        className="text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)] disabled:opacity-40"
                      >
                        <Volume2 size={12} />
                      </button>
                    </div>
                  ))}
            </div>

            {feedback && <p className="text-sm text-[var(--sarema-gold-soft)] mb-3">{feedback}</p>}

            {picked !== null && (
              <button onClick={start} className="rounded bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)] px-3 py-1.5 text-sm font-medium">
                Next
              </button>
            )}
          </>
        )}

        {score.total > 0 && (
          <p className="text-xs text-[var(--sarema-ivory-dim)] mt-4">
            This session: {score.correct} / {score.total} correct.{" "}
            <button onClick={() => setScore({ correct: 0, total: 0 })} className="underline hover:text-[var(--sarema-ivory)]">
              Reset
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
