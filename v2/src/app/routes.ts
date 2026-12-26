import { create } from "zustand";
import type { LucideIcon } from "lucide-react";
import {
  AudioWaveform, BookOpen, CalendarDays, Drum, Ear, Gauge, House,
  Keyboard, Layers, ListMusic, Mic, PenLine, Settings,
  Sparkles, Waves, Wrench,
} from "lucide-react";

export interface RouteDef {
  id: string;
  label: string;
  icon: LucideIcon;
  blurb: string;
  keywords?: string;
  /** needs the Python engine */
  engine?: boolean;
}

/** The five places in the sidebar, plus Settings. */
export const ROUTES: RouteDef[] = [
  { id: "home", label: "Home", icon: House, blurb: "What to do today: your next lesson, today's riyaz, tanpura.", keywords: "today start streak" },
  { id: "learn", label: "Learn", icon: BookOpen, blurb: "Level test, your course, ragas, glossary, reference recordings.", keywords: "course lessons level raga glossary reference path", engine: true },
  { id: "riyaz", label: "Riyaz", icon: Mic, blurb: "The trainer, routines and your progress.", keywords: "practice palta alankar aalap taan sur trainer routines progress" },
  { id: "tools", label: "Tools", icon: Wrench, blurb: "Tanpura, taal & tabla, taal maker, bols, tuner, harmonium, ear training." },
  { id: "studio", label: "Studio", icon: AudioWaveform, blurb: "Analyse a recording, compose phrases and taans, ask the Guru.", engine: true },
  { id: "settings", label: "Settings", icon: Settings, blurb: "Account, data, about." },
];
export const NAV = ROUTES.filter((r) => r.id !== "settings");

/** Everything you can jump to with ⌘K: a label and where it lives ("route:tab"). */
export const DESTINATIONS: { label: string; to: string; icon: LucideIcon; blurb: string; keywords?: string }[] = [
  ...ROUTES.map((r) => ({ label: r.label, to: r.id, icon: r.icon, blurb: r.blurb, keywords: r.keywords })),
  { label: "Level test", to: "learn:path", icon: BookOpen, blurb: "Find your level by singing", keywords: "placement" },
  { label: "Ragas", to: "learn:ragas", icon: BookOpen, blurb: "Every raga's aroh, avroh, pakad" },
  { label: "Glossary", to: "learn:glossary", icon: BookOpen, blurb: "Terms explained" },
  { label: "Reference recordings", to: "learn:reference", icon: BookOpen, blurb: "Recordings to study" },
  { label: "Trainer", to: "riyaz:trainer", icon: Mic, blurb: "Hear a line, sing it back", keywords: "call response karaoke sur feedback" },
  { label: "Routines", to: "riyaz:routines", icon: CalendarDays, blurb: "Ready-made and your own riyaz plans", keywords: "gharana intense" },
  { label: "Progress", to: "riyaz:progress", icon: CalendarDays, blurb: "Weekly review, review queue, performance prep" },
  { label: "Tanpura", to: "tools:tanpura", icon: Waves, blurb: "Real tanpura in any key", keywords: "drone shruti" },
  { label: "Taal & Tabla", to: "tools:taal", icon: Drum, blurb: "Tabla thekas for every taal", keywords: "metronome rhythm theka laya" },
  { label: "Taal Maker", to: "tools:taalmaker", icon: Layers, blurb: "Build your own taal", keywords: "custom taal builder" },
  { label: "Tabla Bols", to: "tools:bols", icon: ListMusic, blurb: "Write tabla compositions and hear them", keywords: "kaida tihai tukda" },
  { label: "Tuner", to: "tools:tuner", icon: Gauge, blurb: "Live swar and cents", keywords: "pitch mic" },
  { label: "Harmonium", to: "tools:harmonium", icon: Keyboard, blurb: "Playable harmonium in your Sa" },
  { label: "Ear training", to: "tools:ear", icon: Ear, blurb: "Name it, sing it, swara chain", keywords: "ear swara recognition" },
  { label: "Analyse", to: "studio:analyse", icon: AudioWaveform, blurb: "Pitch, swar, raga and taal of a recording", keywords: "upload record raga identification" },
  { label: "Phrases", to: "studio:phrases", icon: PenLine, blurb: "Write phrases and fit them to a taal", keywords: "compose palta" },
  { label: "Taans", to: "studio:taans", icon: PenLine, blurb: "Build taans" },
  { label: "My library", to: "studio:library", icon: PenLine, blurb: "Everything you've saved" },
  { label: "Guru", to: "studio:guru", icon: Sparkles, blurb: "AI teacher chat", keywords: "ai chat llm" },
];

/** Old screen names (v1 and earlier v2) → where they live now. */
const ALIAS: Record<string, string> = {
  landing: "home", today: "home", analyze: "studio:analyse", analyse: "studio:analyse", guru: "studio:guru", create: "studio:phrases",
  bandish: "studio:phrases", library: "studio:library", ragas: "learn:ragas", glossary: "learn:glossary", lessons: "learn:path",
  reference: "learn:reference", routines: "riyaz:routines", review: "riyaz:progress", prep: "riyaz:progress", weekly: "riyaz:progress",
  plan: "home", ear: "tools:ear", tanpura: "tools:tanpura", taal: "tools:taal", taalmaker: "tools:taalmaker", bols: "tools:bols",
  tuner: "tools:tuner", harmonium: "tools:harmonium",
};
/** Sub-tabs of old pages that moved. */
const SUB_ALIAS: Record<string, Record<string, string>> = {
  routines: { plan: "home", review: "riyaz:progress", progress: "riyaz:progress", routines: "riyaz:routines" },
  create: { bandish: "studio:phrases", phrases: "studio:phrases", taans: "studio:taans", library: "studio:library" },
  learn: { lessons: "learn:path" },
};

export function resolve(id: string): string {
  const [route, sub] = id.split(":");
  if (sub && SUB_ALIAS[route]?.[sub]) return SUB_ALIAS[route][sub];
  if (ROUTES.some((r) => r.id === route)) return id;
  return ALIAS[route] ?? "home";
}

/** Kept for v1 screens that dispatch "sarema:navigate" with their own view names. */
export const V1_VIEW: Record<string, string> = ALIAS;

export const routeById = (id: string) => ROUTES.find((r) => r.id === id) ?? ROUTES[0];

interface Nav {
  route: string;
  /** tab inside a hub page */
  sub: string | null;
  /** "route" or "route:tab" */
  go: (id: string) => void;
  setSub: (sub: string) => void;
}

export const useNav = create<Nav>((set) => ({
  route: "home",
  sub: null,
  go: (id) => {
    const [route, sub] = resolve(id).split(":");
    set({ route, sub: sub ?? null });
  },
  setSub: (sub) => set({ sub }),
}));
