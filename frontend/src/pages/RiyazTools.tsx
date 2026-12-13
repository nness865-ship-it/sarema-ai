import { useState } from "react";
import TanpuraPlayer from "../components/TanpuraPlayer";
import TaalMetronome from "../components/TaalMetronome";
import CustomTaalBuilder from "../components/CustomTaalBuilder";
import BandishResetter from "../components/BandishResetter";
import PhraseEditor from "../components/PhraseEditor";
import PaltaTaalPlayer from "../components/PaltaTaalPlayer";
import AlankarGenerator from "../components/AlankarGenerator";
import TaanBuilder from "../components/TaanBuilder";
import BolNotationEditor from "../components/BolNotationEditor";
import Tuner from "../components/Tuner";
import SurFeedback from "../components/SurFeedback";
import KaraokeRiyaz from "../components/KaraokeRiyaz";

type RiyazTab = "drone" | "taal" | "phrase" | "karaoke";

const TABS: { id: RiyazTab; label: string }[] = [
  { id: "drone", label: "Drone & Tuning" },
  { id: "taal", label: "Taal & Rhythm" },
  { id: "phrase", label: "Phrase & Taan Practice" },
  { id: "karaoke", label: "Karaoke Riyaz" },
];

export default function RiyazTools() {
  const [tab, setTab] = useState<RiyazTab>("drone");

  return (
    <div className="max-w-3xl mx-auto px-6 py-8 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Riyaz Studio</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          Eleven daily practice companions, grouped below so you're not scrolling past ten other tools to reach the
          one you want. Looking for the AI tutor? That's Guru in the sidebar.
        </p>
      </div>

      <div className="flex gap-1 bg-[var(--sarema-surface)] border border-[var(--sarema-border)] rounded-full p-1 w-fit max-w-full overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
              tab === t.id ? "bg-[var(--sarema-gold)] text-[var(--sarema-on-gold)]" : "text-[var(--sarema-ivory-dim)] hover:text-[var(--sarema-ivory)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* The tanpura stays mounted (just hidden) on every tab, so it keeps
          droning while you switch to the taal / phrase / karaoke tools —
          unmounting it is what stopped the sound. The tuner still unmounts
          when you leave, so it doesn't hold the microphone in the background. */}
      <div className={tab === "drone" ? "space-y-5" : "hidden"}>
        <TanpuraPlayer />
        {/* Mic-based tools unmount off-tab so they don't keep the microphone open. */}
        {tab === "drone" && <SurFeedback />}
        {tab === "drone" && <Tuner />}
      </div>

      {/* Taal and phrase tools stay mounted too (hidden when not shown), so a
          taal or phrase keeps playing when you switch to the tanpura and back
          — unmounting a tab is what stopped its sound. Neither uses the mic. */}
      <div className={tab === "taal" ? "space-y-5" : "hidden"}>
        <TaalMetronome />
        <CustomTaalBuilder />
        <PaltaTaalPlayer />
        <BolNotationEditor />
      </div>

      <div className={tab === "phrase" ? "space-y-5" : "hidden"}>
        <PhraseEditor />
        <AlankarGenerator />
        <TaanBuilder />
        <BandishResetter />
      </div>

      {tab === "karaoke" && <KaraokeRiyaz />}
    </div>
  );
}
