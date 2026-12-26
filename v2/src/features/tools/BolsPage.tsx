import BolNotationEditor from "@/classic/components/BolNotationEditor";

export default function BolsPage() {
  return (
    <div className="classic hub-body fade-up">
      <h1 className="display mb-3 text-[44px] leading-none">Tabla Bols</h1>
      <p className="mb-8 max-w-xl text-[13px] text-fg-dim">Write a tabla or pakhawaj composition (theka, kaida, tihai, tukda) as bols and hear it played on real strokes.</p>
      <BolNotationEditor />
    </div>
  );
}
