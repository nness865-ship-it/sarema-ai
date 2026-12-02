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
import KaraokeRiyaz from "../components/KaraokeRiyaz";

export default function RiyazTools() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-8 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[var(--sarema-ivory)]">Riyaz Tools</h1>
        <p className="text-sm text-[var(--sarema-ivory-dim)] mt-1">
          Daily practice companions — a tanpura drone to sing against, a taal metronome to keep cycle, a builder for
          your own taals, a tool to reimagine a known bandish in a different taal, a phrase editor to build and save
          swara phrases, a way to fit a saved or typed phrase to a taal's matras, a generator for standard alankar
          patterns and a builder for practice taans, a bol notation editor for tabla compositions, a standalone
          tuner for checking a sung or played note against your Sa, and a karaoke-style mode that plays drone/taal
          while you record yourself and shows the pitch contour right away. Looking for the AI tutor? That's the
          Guru tab above.
        </p>
      </div>
      <TanpuraPlayer />
      <TaalMetronome />
      <CustomTaalBuilder />
      <BandishResetter />
      <PhraseEditor />
      <PaltaTaalPlayer />
      <AlankarGenerator />
      <TaanBuilder />
      <BolNotationEditor />
      <Tuner />
      <KaraokeRiyaz />
    </div>
  );
}
