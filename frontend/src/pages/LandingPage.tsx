import { Drum, FlaskConical, GraduationCap, Music2, Music4, Repeat, ScrollText, Waves } from "lucide-react";

interface Props {
  onAnalyze: () => void;
  onRiyaz: () => void;
  onGuru: () => void;
}

const FEATURES = [
  {
    icon: Waves,
    title: "Tonic & swar transcription",
    body: "Real pYIN pitch tracking turns your recording into discrete swars with octave and deviation shown, not guessed.",
  },
  {
    icon: ScrollText,
    title: "Raga identification",
    body: "Rule-based matching against a Hindustani raga knowledge base — ranked with the actual reasoning shown, never a fabricated confidence score.",
  },
  {
    icon: Drum,
    title: "Taal-synced practice score",
    body: "Every swar lined up against the taal's matra cycle, with a playhead that tracks playback in real time.",
  },
  {
    icon: Repeat,
    title: "Taan & alap practice loops",
    body: "Loop any fast passage or phrase, slow it down, and learn it swar-by-swar with octave notation.",
  },
  {
    icon: Music2,
    title: "Tanpura & taal metronome",
    body: "Real tabla strokes and a real tanpura drone — ambient reverb, adjustable scale — to practice riyaz with, no upload needed.",
  },
  {
    icon: GraduationCap,
    title: "Guru — a local AI tutor",
    body: "A conversational tutor that runs entirely on your own computer (no cloud, no cost), grounded in this app's raga/taal data — teaches, quizzes, and gives you real phrases to sing and get feedback on.",
  },
  {
    icon: FlaskConical,
    title: "Honest about its limits",
    body: 'Every heuristic, every "not a trained model" is disclosed in the app itself — nothing here fabricates a result.',
  },
];

export default function LandingPage({ onAnalyze, onRiyaz, onGuru }: Props) {
  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* ambient background glow */}
      <div
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[600px] rounded-full opacity-[0.15] blur-3xl"
        style={{ background: "radial-gradient(circle, var(--sarema-gold) 0%, transparent 70%)" }}
      />
      <div
        className="pointer-events-none absolute top-[420px] right-0 w-[500px] h-[500px] rounded-full opacity-[0.08] blur-3xl"
        style={{ background: "radial-gradient(circle, var(--sarema-gold-soft) 0%, transparent 70%)" }}
      />

      <header className="relative z-10 border-b border-[var(--sarema-border)]/60 px-6 py-4 flex items-center gap-2.5 backdrop-blur-sm">
        <Music4 className="text-[var(--sarema-gold)]" size={22} />
        <span className="font-display text-lg font-medium tracking-wide text-[var(--sarema-ivory)]">SaReMa AI</span>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto px-6">
        <section className="text-center pt-24 pb-20">
          <span className="inline-block text-[11px] uppercase tracking-[0.2em] text-[var(--sarema-gold)] bg-[var(--sarema-gold)]/10 border border-[var(--sarema-gold)]/25 rounded-full px-3 py-1 mb-6">
            Real DSP · Real instruments · No fabricated scores
          </span>
          <h1 className="font-display text-5xl sm:text-6xl font-medium text-[var(--sarema-ivory)] tracking-tight leading-[1.08]">
            Understand and practice
            <br />
            <span className="bg-gradient-to-r from-[var(--sarema-gold-soft)] to-[var(--sarema-gold)] bg-clip-text text-transparent">
              Hindustani classical music
            </span>
          </h1>
          <p className="mt-6 text-base text-[var(--sarema-ivory-dim)] max-w-xl mx-auto leading-relaxed">
            Upload a recording to get real pitch analysis, swar transcription, raga identification, and a
            taal-synced practice score — or jump straight into tanpura and taal practice tools.
          </p>
          <div className="mt-9 flex items-center justify-center gap-3">
            <button
              onClick={onAnalyze}
              style={{ boxShadow: "var(--shadow-gold)" }}
              className="rounded-full bg-gradient-to-b from-[var(--sarema-gold-soft)] to-[var(--sarema-gold)] text-[#15130f] px-6 py-2.5 text-sm font-semibold hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 transition-all"
            >
              Analyze a recording
            </button>
            <button
              onClick={onRiyaz}
              className="rounded-full border border-[var(--sarema-border)] text-[var(--sarema-ivory)] px-6 py-2.5 text-sm font-medium hover:border-[var(--sarema-gold)] hover:-translate-y-0.5 active:translate-y-0 transition-all"
            >
              Riyaz practice tools
            </button>
            <button
              onClick={onGuru}
              className="rounded-full border border-[var(--sarema-border)] text-[var(--sarema-ivory)] px-6 py-2.5 text-sm font-medium hover:border-[var(--sarema-gold)] hover:-translate-y-0.5 active:translate-y-0 transition-all"
            >
              Talk to the Guru
            </button>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-24">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div
              key={title}
              className="group rounded-xl border border-[var(--sarema-border)] bg-[var(--sarema-surface)] p-5 hover:border-[var(--sarema-gold)]/40 hover:-translate-y-0.5 transition-all"
              style={{ boxShadow: "var(--shadow-sm)" }}
            >
              <div className="w-9 h-9 rounded-lg bg-[var(--sarema-gold)]/10 flex items-center justify-center mb-3.5 group-hover:bg-[var(--sarema-gold)]/20 transition-colors">
                <Icon size={17} className="text-[var(--sarema-gold)]" />
              </div>
              <h3 className="text-sm font-medium text-[var(--sarema-ivory)] mb-1.5">{title}</h3>
              <p className="text-[13px] text-[var(--sarema-ivory-dim)] leading-relaxed">{body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="relative z-10 border-t border-[var(--sarema-border)]/60 px-6 py-5 text-center text-xs text-[var(--sarema-ivory-dim)]">
        Built on real DSP (librosa, pYIN) and pretrained source separation (Demucs) — raga/taan/section detection are
        disclosed heuristics, not trained classifiers.
      </footer>
    </div>
  );
}
