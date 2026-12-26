import { ArrowRight } from "lucide-react";
import { useNav } from "@/app/routes";
import CustomTaalBuilder from "@/classic/components/CustomTaalBuilder";

export default function TaalMakerPage() {
  const go = useNav((s) => s.go);
  return (
    <div className="classic hub-body fade-up">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-[44px] leading-none">Taal Maker</h1>
          <p className="mt-3 max-w-xl text-[13px] text-fg-dim">
            Build a taal matra by matra: mark sam, taali and khali, put bols in each matra (several in one for laykari). Saved taals appear with a ✦ in Taal & Tabla and in Riyaz.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => go("taal")} className="flex items-center gap-1.5 rounded-full border border-line-strong px-4 py-2 text-[12px] text-fg hover:bg-ink-3">Play in Taal & Tabla <ArrowRight size={13} /></button>
          <button onClick={() => go("riyaz")} className="flex items-center gap-1.5 rounded-full border border-line-strong px-4 py-2 text-[12px] text-fg hover:bg-ink-3">Practise in Riyaz <ArrowRight size={13} /></button>
        </div>
      </div>
      <CustomTaalBuilder />
    </div>
  );
}
