import { create } from "zustand";
import { useRiyaz } from "@/features/riyaz/store";
import { useNav } from "@/app/routes";
import { logPractice } from "@/core/practiceLog";

export interface StepSettings {
  bpm: number;
  mode: "call" | "along" | "alone";
  after: "stop" | "repeat" | "next" | "random";
  speedUp: number;
  speedMax: number;
  hideNotes: boolean;
  chunk: "whole" | 8 | 4;
  range: "1" | "1.5" | "2";
  taalId: string;
  onSam: boolean;
}

export interface Step {
  title: string;
  exerciseId: string;
  minutes: number;
  /** stay in the current raga if left out */
  ragaId?: string;
  laya?: 1 | 2 | 4;
  /** how to sing this part: shown while it runs */
  how?: string;
  /** Riyaz settings for this part */
  settings?: Partial<StepSettings>;
}

export interface Routine {
  id: string;
  title: string;
  desc: string;
  tags: string[];
  steps: Step[];
  custom?: boolean;
  level?: "Beginner" | "Intermediate" | "Advanced";
  /** where the approach comes from, in a line */
  basis?: string;
  /** a route to return to when it ends (a lesson opened it) */
  returnTo?: string;
}

export const READY_MADE: Routine[] = [
  {
    id: "five", title: "Five-minute riyaz", desc: "For a busy day: five minutes still count", tags: ["Short"],
    steps: [
      { title: "Sa, steady", exerciseId: "long-0", minutes: 1 },
      { title: "Aroha and avaroha", exerciseId: "aroh", minutes: 2 },
      { title: "Sa Re Ga Ma", exerciseId: "a-steps", minutes: 2 },
    ],
  },
  {
    id: "morning", title: "Morning riyaz in Bhairav", desc: "Sa, kharaj, then the morning raga", tags: ["Morning", "Raga"],
    steps: [
      { title: "Sa, steady", exerciseId: "long-0", minutes: 3, ragaId: "bhairav" },
      { title: "Mandra Pa", exerciseId: "long--5", minutes: 2, ragaId: "bhairav" },
      { title: "Bhairav's line", exerciseId: "aroh", minutes: 2, ragaId: "bhairav" },
      { title: "Pakad, slowly", exerciseId: "aalap-pakad", minutes: 2, ragaId: "bhairav" },
      { title: "Pairs", exerciseId: "pairs", minutes: 2, ragaId: "bhairav" },
    ],
  },
  {
    id: "kharaj", title: "Kharaj riyaz", desc: "Low notes held softly, for a fuller voice", tags: ["Morning", "Sur"],
    steps: [
      { title: "Sa", exerciseId: "long-0", minutes: 2, ragaId: "bilawal" },
      { title: "Mandra Pa", exerciseId: "long--5", minutes: 2, ragaId: "bilawal" },
      { title: "Mandra Sa", exerciseId: "long--12", minutes: 2, ragaId: "bilawal" },
      { title: "Aroha in long notes", exerciseId: "aalap-aroh", minutes: 3, ragaId: "bilawal" },
    ],
  },
  {
    id: "yaman", title: "Evening in Yaman", desc: "Sa, the line, the pakad, then a first taan", tags: ["Evening", "Raga"],
    steps: [
      { title: "Sa", exerciseId: "long-0", minutes: 2, ragaId: "yaman" },
      { title: "Aroha and avaroha", exerciseId: "aroh", minutes: 2, ragaId: "yaman" },
      { title: "Pakad", exerciseId: "pakad", minutes: 2, ragaId: "yaman" },
      { title: "Around the vadi", exerciseId: "aalap-vadi", minutes: 3, ragaId: "yaman" },
      { title: "Triplets", exerciseId: "triplets", minutes: 2, ragaId: "yaman" },
      { title: "Sapaat taan", exerciseId: "taan-sapaat", minutes: 2, ragaId: "yaman" },
    ],
  },
  {
    id: "bhupali", title: "Bhupali for sur", desc: "Five notes: the easiest raga to sing in tune", tags: ["Evening", "Raga", "Sur"],
    steps: [
      { title: "Sa", exerciseId: "long-0", minutes: 2, ragaId: "bhupali" },
      { title: "Aroha and avaroha", exerciseId: "aroh", minutes: 2, ragaId: "bhupali" },
      { title: "Pakad, slowly", exerciseId: "aalap-pakad", minutes: 2, ragaId: "bhupali" },
      { title: "Pairs", exerciseId: "pairs", minutes: 2, ragaId: "bhupali" },
      { title: "Leaps", exerciseId: "wide", minutes: 2, ragaId: "bhupali" },
    ],
  },
  {
    id: "alankars1", title: "Alankars 1–5", desc: "The first five alankars, in order", tags: ["Alankars"],
    steps: [
      { title: "Sa Re Ga Ma", exerciseId: "a-steps", minutes: 2 },
      { title: "Sa Sa Re Re", exerciseId: "a-twice", minutes: 2 },
      { title: "Sa Sa Re", exerciseId: "a-ssr", minutes: 2 },
      { title: "Sa Re Sa", exerciseId: "a-srs", minutes: 2 },
      { title: "Sa Ga · Re Ma", exerciseId: "a-sg", minutes: 2 },
    ],
  },
  {
    id: "alankars2", title: "Alankars 6–10", desc: "In threes and fours", tags: ["Alankars"],
    steps: [
      { title: "Sa Re Ga Re Sa", exerciseId: "a-srgrs", minutes: 2 },
      { title: "Sa Ga Re", exerciseId: "a-sgr", minutes: 2 },
      { title: "Sa Re Ga Sa", exerciseId: "a-srgs", minutes: 2 },
      { title: "Sa Re Sa Re", exerciseId: "a-srsr", minutes: 2 },
      { title: "Sa Re Ga Ma Ga Re", exerciseId: "a-srgmgr", minutes: 2 },
    ],
  },
  {
    id: "laya", title: "One alankar, three speeds", desc: "Ekgun, dugun, chaugun", tags: ["Laya"],
    steps: [
      { title: "Ekgun", exerciseId: "a-steps", minutes: 3, laya: 1 },
      { title: "Dugun", exerciseId: "a-steps", minutes: 3, laya: 2 },
      { title: "Chaugun", exerciseId: "a-steps", minutes: 3, laya: 4 },
    ],
  },
  {
    id: "taan", title: "Taan workout", desc: "From fours to full-speed taans", tags: ["Laya", "Raga"],
    steps: [
      { title: "Fours", exerciseId: "fours", minutes: 2, laya: 2 },
      { title: "Turns", exerciseId: "turns", minutes: 2, laya: 2 },
      { title: "Sapaat taan", exerciseId: "taan-sapaat", minutes: 3 },
      { title: "Koot taan", exerciseId: "taan-koot", minutes: 3 },
    ],
  },
  {
    id: "findsur", title: "Find your sur", desc: "Hold Sa, find Pa and upper Sa, then a slow scale", tags: ["Sur", "Short"],
    steps: [
      { title: "Sa", exerciseId: "long-0", minutes: 2, ragaId: "bilawal" },
      { title: "Taar Sa", exerciseId: "long-12", minutes: 2, ragaId: "bilawal" },
      { title: "Sa Re Ga Ma, slow", exerciseId: "a-steps", minutes: 3, ragaId: "bilawal", laya: 1 },
    ],
  },

  // ---------------------------------------------------------------- in depth
  {
    id: "brahma-kharaj", title: "Brahma muhurta kharaj sadhana", level: "Intermediate", tags: ["Intense", "Morning", "Voice"],
    desc: "Early-morning low-note work: settle Sa, then reach below it one note at a time",
    basis: "The traditional kharaj method: work slowly below Sa in the early morning, one lower note at a time, never forcing.",
    steps: [
      { title: "Sa on aakar", exerciseId: "long-0", minutes: 5, ragaId: "bilawal", how: "Open 'aa', mouth relaxed, no push. Breathe low; let the note sit on the tanpura until the beats between you and Sa disappear.", settings: { bpm: 50, mode: "alone", after: "repeat", speedUp: 0 } },
      { title: "Kharaj descent", exerciseId: "kharaj-descent", minutes: 12, ragaId: "bilawal", how: "Go down only as far as stays steady and soft. If a note wobbles, stay on the one above it today; the next note comes in a week, not in a minute.", settings: { bpm: 50, mode: "call", after: "repeat", range: "1.5" } },
      { title: "Mandra Pa", exerciseId: "long--5", minutes: 5, ragaId: "bilawal", how: "Quiet and full. Feel it in the chest, not the throat. Stop if you have to squeeze.", settings: { bpm: 50, mode: "alone", after: "repeat" } },
      { title: "Mandra Sa", exerciseId: "long--12", minutes: 5, ragaId: "bilawal", how: "Only if it comes without strain. Hum it first, then open to 'aa'.", settings: { bpm: 50, mode: "alone", after: "repeat", range: "2" } },
      { title: "Aroha in long notes", exerciseId: "aalap-aroh", minutes: 6, ragaId: "bilawal", how: "Climb back up slowly, each note the same open 'aa' you found low down. No high notes past taar Sa this early.", settings: { bpm: 55, mode: "call", after: "repeat" } },
      { title: "Close on Sa", exerciseId: "long-0", minutes: 3, ragaId: "bilawal", how: "End where you began. Notice how the Sa feels now compared with the first minute.", settings: { bpm: 50, mode: "alone", after: "repeat" } },
    ],
  },
  {
    id: "kirana-swar", title: "Swar lagav, note by note", level: "Intermediate", tags: ["Intense", "Sur", "Raga", "Gharana"],
    desc: "Kirana-style patience: build Todi one note at a time and make every swar land exactly",
    basis: "Kirana gayaki is known above all for intonation and a slow, note-by-note unfolding of the raga.",
    steps: [
      { title: "Sa, then nothing else", exerciseId: "long-0", minutes: 6, ragaId: "todi", how: "Five full minutes on Sa alone. Listen to the tanpura's jawari and tune into it, not over it.", settings: { bpm: 45, mode: "alone", after: "repeat" } },
      { title: "Nyas on every note", exerciseId: "aalap-nyas", minutes: 10, ragaId: "todi", how: "Turn on Trainer (mic). Todi's komal re, ga and dha sit low; each one should show green for the whole hold, not just its start.", settings: { bpm: 45, mode: "call", after: "repeat" } },
      { title: "Badhat", exerciseId: "aalap-badhat", minutes: 14, ragaId: "todi", how: "Don't rush to the next note. Each line earns the next one: only move on when the new note feels like it belongs to Todi.", settings: { bpm: 45, mode: "call", after: "stop" } },
      { title: "Around the vadi", exerciseId: "aalap-vadi", minutes: 6, ragaId: "todi", how: "Rest on the vadi and samvadi as if they were home. Approach them from above and below.", settings: { bpm: 45, mode: "call", after: "repeat" } },
      { title: "Pakad, slowly", exerciseId: "aalap-pakad", minutes: 6, ragaId: "todi", how: "Now with the notes hidden: you should know where each one goes by now.", settings: { bpm: 45, mode: "call", after: "repeat", hideNotes: true } },
    ],
  },
  {
    id: "indore-merukhand", title: "Merukhand sadhana in Marwa", level: "Advanced", tags: ["Intense", "Raga", "Gharana"],
    desc: "Every ordering of a few notes, slowly, the way the Indore style builds a raga",
    basis: "Merukhand (permutations of a fixed set of notes) came from the Bhendibazar gharana and was central to Ustad Amir Khan's training and to the Indore gharana.",
    steps: [
      { title: "Sa", exerciseId: "long-0", minutes: 3, ragaId: "marwa", how: "Marwa barely rests on Sa; still, tune it first so komal re is measured against something steady.", settings: { bpm: 45, mode: "alone", after: "repeat" } },
      { title: "Marwa in long notes", exerciseId: "aalap-aroh", minutes: 6, ragaId: "marwa", how: "Komal re low and searching, tivra Ma bright. Two beats each.", settings: { bpm: 50, mode: "call", after: "repeat" } },
      { title: "Merukhand of three", exerciseId: "meru-3", minutes: 8, ragaId: "marwa", how: "Six orders of the same three notes. Sing in sargam first, then on aakar. Same weight on every note.", settings: { bpm: 60, mode: "call", after: "repeat", speedUp: 0 } },
      { title: "Merukhand of four", exerciseId: "meru-4", minutes: 12, ragaId: "marwa", how: "Twenty-four orders. Hide the notes after the first pass and work them out by ear: this is the point of merukhand.", settings: { bpm: 60, mode: "call", after: "repeat", hideNotes: true } },
      { title: "Badhat", exerciseId: "aalap-badhat", minutes: 8, ragaId: "marwa", how: "Now unfold Marwa freely, using any of the orders you just practised.", settings: { bpm: 45, mode: "call", after: "stop", hideNotes: false } },
    ],
  },
  {
    id: "taan-ladder", title: "Taan speed ladder", level: "Advanced", tags: ["Intense", "Laya"],
    desc: "Slow-to-fast work on one taan: the tempo climbs a little every round",
    basis: "A teacher's 'one lick' method: alternate single and double speed, nudge the metronome up a few bpm at a time, then back off and consolidate.",
    steps: [
      { title: "Fours, ekgun ↔ dugun", exerciseId: "laya-dugun", minutes: 6, how: "Clean, even notes. The double-speed half should feel like the slow half, only closer together.", settings: { bpm: 60, mode: "call", after: "repeat", speedUp: 0 } },
      { title: "Koot taan, climbing", exerciseId: "taan-koot", minutes: 10, how: "Each round is a few bpm faster. When the notes start to blur, that's your edge: stay there two rounds, then let it climb.", settings: { bpm: 60, mode: "call", after: "repeat", speedUp: 4, speedMax: 120 } },
      { title: "Sapaat taan, climbing", exerciseId: "taan-sapaat", minutes: 8, how: "Straight runs, every note distinct on aakar. Breathe before the line, not in the middle.", settings: { bpm: 70, mode: "call", after: "repeat", speedUp: 4, speedMax: 130 } },
      { title: "Back off and consolidate", exerciseId: "taan-mishra", minutes: 8, how: "A notch below your edge, the speed you can sing cleanly every time. This is the tempo that becomes yours.", settings: { bpm: 90, mode: "call", after: "repeat", speedUp: 0 } },
      { title: "Laykari ladder", exerciseId: "laya-ladder", minutes: 5, how: "Ekgun, dugun, chaugun in one line: the tabla never changes, only you do.", settings: { bpm: 60, mode: "along", after: "repeat" } },
    ],
  },
  {
    id: "jaipur-gamak", title: "Gamak and vakra taans", level: "Advanced", tags: ["Intense", "Gharana", "Laya"],
    desc: "Spiralling gamak taans and zigzag phrases in Bhimpalasi",
    basis: "Jaipur-Atrauli singing is known for vakra (zigzag) phrases and for gamak taans that spiral rather than run straight.",
    steps: [
      { title: "Aroha on aakar", exerciseId: "aalap-aroh", minutes: 5, ragaId: "bhimpalasi", how: "Full aakar, no sargam. Bhimpalasi skips Re and Dha going up.", settings: { bpm: 55, mode: "call", after: "repeat" } },
      { title: "Gamak preparation", exerciseId: "gamak-prep", minutes: 6, ragaId: "bhimpalasi", how: "Each note three times with a small push from the breath on each, not from the throat.", settings: { bpm: 60, mode: "call", after: "repeat", speedUp: 3, speedMax: 90 } },
      { title: "Gamak taan", exerciseId: "taan-gamak", minutes: 8, ragaId: "bhimpalasi", how: "Doubled notes, each with its own weight. Slow enough that you can hear both of every pair.", settings: { bpm: 60, mode: "call", after: "repeat", speedUp: 3, speedMax: 100 } },
      { title: "Vakra taan", exerciseId: "taan-vakra", minutes: 8, ragaId: "bhimpalasi", how: "Two up, one back. Keep the shape; don't let it straighten into a scale as it speeds up.", settings: { bpm: 60, mode: "call", after: "repeat", speedUp: 3, speedMax: 100 } },
      { title: "Tihai to sam", exerciseId: "tihai-pakad", minutes: 5, ragaId: "bhimpalasi", how: "Three times, and the last note lands on sam with the tabla's dha.", settings: { mode: "call", after: "repeat", taalId: "teentaal", onSam: true } },
    ],
  },
  {
    id: "patiala-sargam", title: "Sargam taans at speed", level: "Advanced", tags: ["Intense", "Gharana", "Laya"],
    desc: "Clear, fast sargam: every syllable audible at chaugun",
    basis: "The Patiala style is famous for dazzling taan work including high-speed sargam taans, and asks for clean sargam and aakar.",
    steps: [
      { title: "Pairs in dugun", exerciseId: "pairs", minutes: 5, ragaId: "kafi", how: "Sing the syllables (Sa Re, Re ga…) crisply. Kafi's komal ga and ni are clear, not slid.", settings: { bpm: 70, mode: "call", after: "repeat" } },
      { title: "Fours, climbing", exerciseId: "fours", minutes: 7, ragaId: "kafi", how: "Consonants light and quick, vowels short. Speed comes from clarity.", settings: { bpm: 70, mode: "call", after: "repeat", speedUp: 4, speedMax: 120 } },
      { title: "Alankarik taan", exerciseId: "taan-alankarik", minutes: 7, ragaId: "kafi", how: "In sargam first, then repeat the same pass on aakar.", settings: { bpm: 80, mode: "call", after: "repeat", speedUp: 3, speedMax: 120 } },
      { title: "Sapaat taan", exerciseId: "taan-sapaat", minutes: 6, ragaId: "kafi", how: "Up and down in one breath.", settings: { bpm: 90, mode: "call", after: "repeat", speedUp: 3, speedMax: 140 } },
      { title: "Surprise round", exerciseId: "taan-koot", minutes: 6, ragaId: "kafi", how: "The exercise changes every time it ends: you have to read and react.", settings: { bpm: 90, mode: "call", after: "random" } },
    ],
  },
  {
    id: "gwalior-alankar", title: "Alankars and sapaat taans", level: "Intermediate", tags: ["Intense", "Alankars", "Gharana"],
    desc: "A long, systematic run through the alankars, then straight taans",
    basis: "Gwalior is the oldest khayal gharana; its singing gives sapaat (straight) taans an important place.",
    steps: [
      { title: "Sa Re Ga Ma", exerciseId: "a-steps", minutes: 4, ragaId: "bilawal", settings: { bpm: 80, mode: "call", after: "repeat" } },
      { title: "Alankars, one after another", exerciseId: "a-twice", minutes: 16, ragaId: "bilawal", how: "This part moves through every alankar on its own. Ekgun first time; if one is easy, switch Laya to dugun.", settings: { bpm: 80, mode: "call", after: "next" } },
      { title: "Sapaat taan", exerciseId: "taan-sapaat", minutes: 8, ragaId: "bilawal", how: "Straight up, straight down, aakar.", settings: { bpm: 70, mode: "call", after: "repeat", speedUp: 3, speedMax: 110 } },
      { title: "Tihai rising", exerciseId: "tihai-aroh", minutes: 5, ragaId: "bilawal", how: "Count the gaps; the third phrase must land on sam.", settings: { mode: "call", after: "repeat", taalId: "teentaal", onSam: true } },
    ],
  },
  {
    id: "agra-laya", title: "Layakari workout", level: "Advanced", tags: ["Intense", "Laya", "Gharana"],
    desc: "Rhythm first: speeds against a fixed theka, and tihais in Jhaptaal",
    basis: "The Agra gharana treats layakari as the foundation the bandish is built on.",
    steps: [
      { title: "Ekgun to dugun", exerciseId: "laya-dugun", minutes: 6, ragaId: "desh", how: "Clap the taal with one hand while you sing.", settings: { bpm: 70, mode: "along", after: "repeat", taalId: "jhaptaal" } },
      { title: "Laykari ladder", exerciseId: "laya-ladder", minutes: 8, ragaId: "desh", how: "Ekgun, dugun, chaugun. Hide the notes and keep your place by the tabla alone.", settings: { bpm: 60, mode: "along", after: "repeat", hideNotes: true, taalId: "jhaptaal" } },
      { title: "Tihai on the pakad", exerciseId: "tihai-pakad", minutes: 7, ragaId: "desh", how: "In Jhaptaal's 10 beats. Land on sam, then try it in Teentaal and feel the difference.", settings: { mode: "call", after: "repeat", taalId: "jhaptaal", onSam: true, hideNotes: false } },
      { title: "Fast tihai", exerciseId: "tihai-fast", minutes: 6, ragaId: "desh", how: "Chaugun, falling onto sam.", settings: { mode: "call", after: "repeat", taalId: "jhaptaal", onSam: true } },
      { title: "Phrase drill", exerciseId: "drill-fast", minutes: 6, ragaId: "desh", how: "New phrases every round, in dugun: react, don't memorise.", settings: { bpm: 70, mode: "call", after: "repeat", taalId: "jhaptaal", onSam: false } },
    ],
  },
  {
    id: "range-taar", title: "Range builder: up to taar Pa", level: "Intermediate", tags: ["Intense", "Voice"],
    desc: "Open the top of the voice safely, then bring it home",
    basis: "Voice training aims at comfortable access to all three saptaks and smooth movement between them.",
    steps: [
      { title: "Sa", exerciseId: "long-0", minutes: 3, ragaId: "bilawal", settings: { bpm: 50, mode: "alone", after: "repeat" } },
      { title: "Taar Sa", exerciseId: "long-12", minutes: 4, ragaId: "bilawal", how: "Light, not loud. If it pinches, sing it softer, not lower.", settings: { bpm: 50, mode: "alone", after: "repeat" } },
      { title: "Pairs over two octaves", exerciseId: "pairs", minutes: 7, ragaId: "bilawal", how: "Mandra Pa to taar Pa. Keep the same vowel shape from bottom to top.", settings: { bpm: 70, mode: "call", after: "repeat", range: "2" } },
      { title: "Leaps", exerciseId: "wide", minutes: 6, ragaId: "bilawal", how: "Skip a note each time; land in the middle of the note, not on its edge.", settings: { bpm: 70, mode: "call", after: "repeat", range: "2" } },
      { title: "Sapaat taan, two octaves", exerciseId: "taan-sapaat", minutes: 6, ragaId: "bilawal", how: "Whole range in one run. Slow enough to stay in tune at the top.", settings: { bpm: 60, mode: "call", after: "repeat", range: "2" } },
      { title: "Back to kharaj", exerciseId: "long--5", minutes: 3, ragaId: "bilawal", how: "Finish low and easy to settle the voice.", settings: { bpm: 50, mode: "alone", after: "repeat", range: "1" } },
    ],
  },
  {
    id: "sur-shuddhi", title: "Sur shuddhi with Trainer", level: "Intermediate", tags: ["Intense", "Sur"],
    desc: "Measured intonation: the mic marks every note, then the notes disappear",
    basis: "Long notes and slow sargam against the drone are the classic route to steady intonation.",
    steps: [
      { title: "Every note, long", exerciseId: "long-ladder", minutes: 8, ragaId: "yaman", how: "Turn on Trainer (mic, headphones). Aim for every bar green for the whole hold.", settings: { bpm: 50, mode: "call", after: "repeat" } },
      { title: "Nyas on every note", exerciseId: "aalap-nyas", minutes: 6, ragaId: "yaman", how: "Notice which notes drift sharp or flat in the Trainer; those are tomorrow's work.", settings: { bpm: 50, mode: "call", after: "repeat" } },
      { title: "Pairs, notes hidden", exerciseId: "pairs", minutes: 6, ragaId: "yaman", how: "Memory and pitch together: you hear it once, then sing it without seeing it.", settings: { bpm: 70, mode: "call", after: "repeat", hideNotes: true } },
      { title: "Phrase drill, hidden", exerciseId: "drill", minutes: 6, ragaId: "yaman", how: "New phrases every round, no notation. This is ear and voice at once.", settings: { bpm: 70, mode: "call", after: "repeat", hideNotes: true } },
    ],
  },
  {
    id: "full-90", title: "The full riyaz (90 minutes)", level: "Advanced", tags: ["Intense", "Raga", "Voice", "Laya"],
    desc: "A complete session: Sa, kharaj, alankars, aalap, merukhand, taans, tihai, cool-down",
    basis: "Follows the usual order of a full riyaz: Sa and swar work, alankars, then raga aalap and taans, ending gently.",
    steps: [
      { title: "Sa", exerciseId: "long-0", minutes: 6, how: "Settle in. Nothing else matters until Sa is steady.", settings: { bpm: 50, mode: "alone", after: "repeat" } },
      { title: "Kharaj descent", exerciseId: "kharaj-descent", minutes: 10, settings: { bpm: 50, mode: "call", after: "repeat", range: "1.5" } },
      { title: "Alankars", exerciseId: "a-steps", minutes: 14, how: "Moves through the alankars on its own; sing each in sargam, then aakar.", settings: { bpm: 80, mode: "call", after: "next", range: "1" } },
      { title: "Aroha, avaroha, pakad", exerciseId: "aroh", minutes: 6, settings: { bpm: 60, mode: "call", after: "repeat" } },
      { title: "Badhat", exerciseId: "aalap-badhat", minutes: 14, how: "Slow aalap, note by note. Rest on each new note before going further.", settings: { bpm: 45, mode: "call", after: "stop" } },
      { title: "Merukhand of three", exerciseId: "meru-3", minutes: 8, settings: { bpm: 60, mode: "call", after: "repeat" } },
      { title: "Taans, climbing", exerciseId: "taan-koot", minutes: 12, how: "Starts slow and climbs every round. Back off when it blurs.", settings: { bpm: 60, mode: "call", after: "repeat", speedUp: 4, speedMax: 120 } },
      { title: "Tihai", exerciseId: "tihai-pakad", minutes: 6, settings: { mode: "call", after: "repeat", taalId: "teentaal", onSam: true } },
      { title: "Phrase drill", exerciseId: "drill", minutes: 8, settings: { bpm: 70, mode: "call", after: "repeat", onSam: false } },
      { title: "Cool-down: long notes", exerciseId: "long-ladder", minutes: 6, how: "Soft and slow. Let the voice come back down to rest.", settings: { bpm: 45, mode: "call", after: "repeat" } },
    ],
  },
  {
    id: "darbari-night", title: "Night riyaz in Darbari", level: "Advanced", tags: ["Intense", "Raga", "Evening"],
    desc: "Deep, slow work in the low register: Darbari's andolit ga and dha",
    basis: "Darbari Kanada is a late-night raga sung low and slow, with its komal ga and dha held in a gentle oscillation (andolan).",
    steps: [
      { title: "Mandra Pa", exerciseId: "long--5", minutes: 5, ragaId: "darbari-kanada", how: "Darbari lives low: start here, not at Sa.", settings: { bpm: 40, mode: "alone", after: "repeat" } },
      { title: "Kharaj descent", exerciseId: "kharaj-descent", minutes: 8, ragaId: "darbari-kanada", settings: { bpm: 40, mode: "call", after: "repeat", range: "1.5" } },
      { title: "Nyas on every note", exerciseId: "aalap-nyas", minutes: 10, ragaId: "darbari-kanada", how: "On komal ga and komal dha, let the note sway very slightly on the hold: an andolan, not a vibrato.", settings: { bpm: 40, mode: "call", after: "repeat" } },
      { title: "Badhat", exerciseId: "aalap-badhat", minutes: 14, ragaId: "darbari-kanada", settings: { bpm: 40, mode: "call", after: "stop" } },
      { title: "Pakad, slowly", exerciseId: "aalap-pakad", minutes: 6, ragaId: "darbari-kanada", settings: { bpm: 40, mode: "call", after: "repeat" } },
    ],
  },
];

export const minutesOf = (r: Routine) => r.steps.reduce((a, s) => a + s.minutes, 0);

const CKEY = "sarema2:routines";
const loadCustom = (): Routine[] => { try { return JSON.parse(localStorage.getItem(CKEY) ?? "[]"); } catch { return []; } };

interface RunState {
  custom: Routine[];
  running: { routine: Routine; step: number; stepStarted: number; started: number } | null;
  start: (r: Routine) => void;
  goStep: (i: number) => void;
  end: () => void;
  saveCustom: (r: Routine) => void;
  deleteCustom: (id: string) => void;
}

function applyStep(s: Step) {
  const riyaz = useRiyaz.getState();
  const st = s.settings ?? {};
  // Raga, taal and range first: they decide which exercises exist.
  const base: Record<string, unknown> = {};
  if (s.ragaId && s.ragaId !== riyaz.ragaId) base.ragaId = s.ragaId;
  if (st.taalId && st.taalId !== riyaz.taalId) base.taalId = st.taalId;
  if (st.range && st.range !== riyaz.range) base.range = st.range;
  if (Object.keys(base).length) useRiyaz.getState().set(base);
  useRiyaz.getState().pick(s.exerciseId);
  const rest: Record<string, unknown> = {};
  for (const k of ["bpm", "mode", "after", "speedUp", "speedMax", "hideNotes", "chunk", "onSam"] as const) if (st[k] !== undefined) rest[k] = st[k];
  // routines decide their own speed-up: off unless the part asks for it
  if (st.after === "repeat" && st.speedUp === undefined) rest.speedUp = 0;
  if (s.laya) rest.laya = s.laya;
  if (Object.keys(rest).length) useRiyaz.getState().set(rest);
}

export const useRoutines = create<RunState>((set, get) => ({
  custom: loadCustom(),
  running: null,
  start: (routine) => {
    set({ running: { routine, step: 0, stepStarted: Date.now(), started: Date.now() } });
    applyStep(routine.steps[0]);
    useNav.getState().go("riyaz");
  },
  goStep: (i) => {
    const r = get().running;
    if (!r) return;
    if (i >= r.routine.steps.length) return get().end();
    set({ running: { ...r, step: i, stepStarted: Date.now() } });
    const wasPlaying = useRiyaz.getState().playing;
    if (wasPlaying) useRiyaz.getState().stop();
    applyStep(r.routine.steps[i]);
    if (wasPlaying) void useRiyaz.getState().toggle();
  },
  end: () => {
    const r = get().running;
    if (r) logPractice({ kind: "routine", seconds: 0, exercise: r.routine.title });
    if (useRiyaz.getState().playing) useRiyaz.getState().stop();
    set({ running: null });
    if (r?.routine.returnTo) useNav.getState().go(r.routine.returnTo);
  },
  saveCustom: (r) => {
    const custom = [...get().custom.filter((c) => c.id !== r.id), { ...r, custom: true }];
    localStorage.setItem(CKEY, JSON.stringify(custom));
    set({ custom });
  },
  deleteCustom: (id) => {
    const custom = get().custom.filter((c) => c.id !== id);
    localStorage.setItem(CKEY, JSON.stringify(custom));
    set({ custom });
  },
}));
