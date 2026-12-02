import GuruChat from "../components/GuruChat";

export default function GuruPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-8 h-[calc(100vh-130px)] flex flex-col">
      <div className="mb-4 shrink-0">
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Guru</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          A conversational tutor for Hindustani classical music — ask questions, learn a raga step by step, and
          practice with real feedback. Runs entirely on your own computer; nothing you say leaves your machine.
        </p>
      </div>
      <GuruChat />
    </div>
  );
}
