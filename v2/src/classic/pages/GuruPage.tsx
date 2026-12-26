import GuruChat from "../components/GuruChat";

export default function GuruPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-8 h-[calc(100vh-130px)] flex flex-col">
      <div className="mb-4 shrink-0">
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Guru</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">Ask anything about ragas, taals or technique, or ask to be taught a raga step by step. Runs on your computer.</p>
      </div>
      <GuruChat />
    </div>
  );
}
