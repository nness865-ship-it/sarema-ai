import AnalyzeApp from "@/classic/pages/AnalyzeApp";

export default function AnalysePage() {
  return (
    <div className="classic fade-up">
      <h1 className="display mb-2 text-[44px] leading-none">Analyse</h1>
      <p className="mb-8 max-w-[62ch] text-[15px] text-fg-dim">Upload or record yourself singing. SaReMa finds your Sa, writes out every swar, and names the raga and taal.</p>
      <AnalyzeApp />
    </div>
  );
}
