import { noteName, ragaById, type Raga } from "@/core/music/ragas";
import type { StepSettings } from "@/features/routines/routines";

/**
 * The SaReMa course: three levels → modules → lessons → interactive steps.
 * Notes are semitones from madhya Sa (negative = mandra, 12+ = taar).
 */

export type LessonStep =
  /** a short explanation; `notes` adds a play button */
  | { k: "read"; title: string; body: string; notes?: number[] }
  /** hear a line, with the tanpura */
  | { k: "listen"; title: string; body?: string; notes: number[]; gap?: number }
  /** sing each note back; graded live from the mic */
  | { k: "sing"; title: string; body?: string; notes: number[]; hold?: number }
  /** one multiple-choice question, optionally with sound */
  | { k: "quiz"; q: string; play?: number[]; together?: boolean; cents?: number; opts: string[]; a: number; why?: string }
  /** generated ear questions: Sa, then a swar from the pool — name it */
  | { k: "ear"; title: string; pool: number[]; count: number }
  /** a timed practice in the Riyaz trainer */
  | { k: "riyaz"; title: string; body: string; ragaId: string; exerciseId: string; minutes: number; settings?: Partial<StepSettings> };

export interface Lesson {
  id: string;
  title: string;
  blurb: string;
  steps: LessonStep[];
}
export interface Module {
  id: string;
  title: string;
  blurb: string;
  lessons: Lesson[];
}
export type LevelId = "shuruaat" | "abhyaas" | "sadhana";
export interface Level {
  id: LevelId;
  name: string;
  en: string;
  blurb: string;
  modules: Module[];
}

const S = 0, r = 1, R = 2, g = 3, G = 4, M = 5, m = 6, P = 7, d = 8, D = 9, n = 10, N = 11, S2 = 12;
const say = (ns: number[]) => ns.map(noteName).join(" ");

// ------------------------------------------------------------- raga lessons (generated)

const FAMILIES: [string, number[]][] = [["Re", [1, 2]], ["Ga", [3, 4]], ["Ma", [5, 6]], ["Pa", [7]], ["Dha", [8, 9]], ["Ni", [10, 11]]];

/** Swar families (Re, Ga…) the raga never uses in any form. */
export function absent(raga: Raga): string[] {
  const all = new Set([...raga.upSet, ...raga.downSet, ...raga.pakad.map((x) => ((x % 12) + 12) % 12)]);
  return FAMILIES.filter(([, xs]) => !xs.some((x) => all.has(x))).map(([name]) => name);
}

function pick3(correct: string, pool: string[]): { opts: string[]; a: number } {
  const others = pool.filter((p) => p !== correct).slice(0, 3);
  const opts = [...others];
  const a = correct.length % (opts.length + 1);
  opts.splice(a, 0, correct);
  return { opts, a };
}

export function ragaLessons(id: string, opts: { taal?: string } = {}): Lesson[] {
  const raga = ragaById(id);
  const gone = absent(raga);
  const vadi = noteName(raga.vadi);
  const swarNames = ["Sa", "Re", "Ga", "Ma", "Pa", "Dha", "Ni"];
  const meet: LessonStep[] = [
    {
      k: "read",
      title: `Meet Raag ${raga.name}`,
      body: `${raga.name} belongs to ${raga.thaat} thaat and is sung in the ${raga.time.toLowerCase()}. It is a ${raga.jati.toLowerCase()} raga: the jati counts how many notes it uses going up and coming down. ${raga.notes}`,
    },
    { k: "listen", title: "The aroh", body: `Up the raga: ${say(raga.aroh)}`, notes: raga.aroh, gap: 0.7 },
    { k: "sing", title: "Sing the aroh", body: "Hold each note until it turns green.", notes: raga.aroh },
    { k: "listen", title: "The avroh", body: `Coming down: ${say(raga.avroh)}`, notes: raga.avroh, gap: 0.7 },
    { k: "sing", title: "Sing the avroh", notes: raga.avroh },
  ];
  if (gone.length) {
    const q = pick3(gone[0], swarNames.filter((x) => x === gone[0] || !gone.includes(x)));
    meet.push({ k: "quiz", q: `Which swar does ${raga.name} leave out completely?`, opts: q.opts, a: q.a, why: `${raga.name} never uses ${gone.join(" or ")}, in any form. Singing it here would break the raga.` });
  }
  const vq = pick3(vadi, Array.from(new Set([vadi, ...[...raga.upSet].map(noteName)])).slice(0, 5));
  meet.push({ k: "quiz", q: `The vadi is the raga's most important note. Which is it in ${raga.name}?`, opts: vq.opts, a: vq.a, why: `${vadi} is the vadi, with ${noteName(raga.samvadi)} as samvadi. Phrases keep returning to it, and you rest on it.` });

  const pakad: LessonStep[] = [
    { k: "read", title: "The pakad", body: `The pakad is the short phrase that identifies ${raga.name}, the way a face identifies a person. Sing it slowly and let each note settle before moving on.` },
    { k: "listen", title: `${raga.name}'s pakad`, body: say(raga.pakad), notes: raga.pakad, gap: 0.8 },
    { k: "sing", title: "Sing the pakad", notes: raga.pakad },
    { k: "riyaz", title: "Pakad in call and response", body: "The trainer plays the pakad, you answer. Five minutes, slowly.", ragaId: raga.id, exerciseId: "pakad", minutes: 5, settings: { mode: "call", bpm: 60, after: "repeat", ...(opts.taal ? { taalId: opts.taal } : {}) } },
    { k: "riyaz", title: "Aroh and avroh with the tabla", body: "Up and down the raga in call and response, then once more together.", ragaId: raga.id, exerciseId: "aroh", minutes: 5, settings: { mode: "call", bpm: 70, after: "repeat" } },
  ];
  return [
    { id: `${id}-meet`, title: `Meet ${raga.name}`, blurb: "Aroh, avroh, vadi and what to leave out", steps: meet },
    { id: `${id}-pakad`, title: `${raga.name}'s pakad`, blurb: "The phrase that names the raga", steps: pakad },
  ];
}

// ------------------------------------------------------------- level 1

const L1: Module[] = [
  {
    id: "sa",
    title: "Find your Sa",
    blurb: "The one note everything else is measured from",
    lessons: [
      {
        id: "sa-home",
        title: "Sa is home",
        blurb: "Hear it, hold it, find it again",
        steps: [
          { k: "read", title: "Sa is home", body: "In Hindustani music there is no fixed pitch called Sa. You choose a comfortable low note and that becomes Sa; every other swar is measured from it. The tanpura keeps playing it so you never lose your way home." },
          { k: "listen", title: "This is your Sa", body: "Listen with the tanpura. Notice how it sits inside the drone.", notes: [S], gap: 2.4 },
          { k: "sing", title: "Hold Sa", body: "Sing \"aa\" on Sa. Keep it steady until it turns green.", notes: [S], hold: 1.6 },
          { k: "quiz", q: "Is the second note higher or lower than Sa?", play: [S, 2], opts: ["Higher", "Lower"], a: 0, why: "That was Re, one step above Sa." },
          { k: "quiz", q: "And this one?", play: [S, -1], opts: ["Higher", "Lower"], a: 1, why: "That was mandra Ni, just below Sa. Low notes sit under the tanpura's Sa." },
          { k: "sing", title: "Sa once more", body: "Breathe, then find Sa again on your own.", notes: [S], hold: 2 },
        ],
      },
      {
        id: "sa-pa",
        title: "Sa, Pa and the tanpura",
        blurb: "The two notes that never change",
        steps: [
          { k: "read", title: "Achal swar", body: "Sa and Pa are achal, \"immovable\": no komal or tivra version exists. Pa is the fifth above Sa, and most tanpuras are tuned Pa Sa Sa Sa. When your Pa is in tune it locks with the drone and the sound blooms." },
          { k: "listen", title: "Sa, Pa, taar Sa", notes: [S, P, S2], gap: 1.1 },
          { k: "sing", title: "Sing Sa and Pa", notes: [S, P, S], hold: 1.2 },
          { k: "quiz", q: "Sa and Pa together. Is the Pa in tune?", play: [S, P], together: true, cents: 0, opts: ["In tune", "Out of tune"], a: 0, why: "It was in tune: smooth, with no beating." },
          { k: "quiz", q: "And now?", play: [S, P], together: true, cents: 28, opts: ["In tune", "Out of tune"], a: 1, why: "Pa was 28 cents sharp. Hear the slow wobble, the beating? That's what out of tune sounds like." },
          { k: "riyaz", title: "Long notes on Sa", body: "Kharaj-style long notes: hold Sa as long as your breath allows, rest, repeat. Three minutes.", ragaId: "bilawal", exerciseId: "long-0", minutes: 3, settings: { mode: "along", bpm: 50, after: "repeat" } },
        ],
      },
    ],
  },
  {
    id: "shuddh",
    title: "The seven shuddh swars",
    blurb: "Sa Re Ga Ma Pa Dha Ni, one at a time",
    lessons: [
      {
        id: "srg",
        title: "Sa, Re, Ga",
        blurb: "The first three steps",
        steps: [
          { k: "read", title: "Shuddh means natural", body: "The seven natural (shuddh) swars are Sa Re Ga Ma Pa Dha Ni. Like do-re-mi, but each is tuned to your Sa, not to a piano. Start with the first three." },
          { k: "listen", title: "Sa Re Ga", notes: [S, R, G, R, S], gap: 0.8 },
          { k: "sing", title: "Sing Sa Re Ga", notes: [S, R, G], hold: 1 },
          { k: "ear", title: "Name the swar", pool: [S, R, G], count: 4 },
        ],
      },
      {
        id: "mp",
        title: "Ma and Pa",
        blurb: "Halfway up",
        steps: [
          { k: "listen", title: "Sa to Pa", notes: [S, R, G, M, P], gap: 0.7 },
          { k: "sing", title: "Sing up to Pa", notes: [S, R, G, M, P], hold: 0.9 },
          { k: "sing", title: "And back down", notes: [P, M, G, R, S], hold: 0.9 },
          { k: "ear", title: "Name the swar", pool: [S, R, G, M, P], count: 5 },
        ],
      },
      {
        id: "dns",
        title: "Dha, Ni, taar Sa",
        blurb: "The whole saptak",
        steps: [
          { k: "read", title: "One saptak", body: "Seven swars make a saptak. After Ni comes Sa again, one saptak up: taar Sa. Below your Sa is the mandra saptak, used for kharaj riyaz." },
          { k: "listen", title: "The full scale", notes: [S, R, G, M, P, D, N, S2], gap: 0.6 },
          { k: "sing", title: "Sing the full scale", notes: [S, R, G, M, P, D, N, S2], hold: 0.8 },
          { k: "ear", title: "Name the swar", pool: [S, R, G, M, P, D, N], count: 6 },
          { k: "riyaz", title: "Aroh and avroh in Bilawal", body: "Bilawal uses exactly the seven shuddh swars. Call and response, slowly.", ragaId: "bilawal", exerciseId: "aroh", minutes: 5, settings: { mode: "call", bpm: 60, after: "repeat" } },
        ],
      },
    ],
  },
  {
    id: "alankar1",
    title: "First alankars",
    blurb: "Patterns that train voice and memory",
    lessons: [
      {
        id: "al-steps",
        title: "Steps and pairs",
        blurb: "Sa Re Ga · Re Ga Ma",
        steps: [
          { k: "read", title: "What alankars do", body: "An alankar (or palta) is a small pattern carried up the scale: Sa Re Ga, then Re Ga Ma, then Ga Ma Pa. They make every swar reachable from every other, and they build agility without strain." },
          { k: "listen", title: "Sa Re Ga · Re Ga Ma · Ga Ma Pa", notes: [S, R, G, R, G, M, G, M, P], gap: 0.45 },
          { k: "sing", title: "Sing the first two groups", notes: [S, R, G, R, G, M], hold: 0.6 },
          { k: "riyaz", title: "Alankar: Sa Re Ga Re Sa", body: "Up the scale and back, in call and response.", ragaId: "bilawal", exerciseId: "a-srgrs", minutes: 5, settings: { mode: "call", bpm: 70, after: "repeat" } },
        ],
      },
      {
        id: "al-jumps",
        title: "Jumps",
        blurb: "Sa Ga · Re Ma",
        steps: [
          { k: "listen", title: "Sa Ga · Re Ma · Ga Pa", notes: [S, G, R, M, G, P], gap: 0.55 },
          { k: "sing", title: "Sing the jumps", notes: [S, G, R, M, G, P], hold: 0.7 },
          { k: "quiz", q: "In the pattern Sa Ga · Re Ma, what comes next?", opts: ["Ga Pa", "Ma Dha", "Re Ga", "Pa Ni"], a: 0, why: "Each pair starts one swar higher: Sa Ga, Re Ma, Ga Pa." },
          { k: "riyaz", title: "Alankar: Sa Ga · Re Ma", body: "Call and response, then let it repeat.", ragaId: "bilawal", exerciseId: "a-sg", minutes: 5, settings: { mode: "call", bpm: 70, after: "repeat" } },
        ],
      },
    ],
  },
  { id: "bhupali", title: "Raag Bhupali", blurb: "Your first raga: five notes, evening calm", lessons: ragaLessons("bhupali") },
  {
    id: "teentaal",
    title: "Teentaal and keeping time",
    blurb: "Sixteen matras, sam and khali",
    lessons: [
      {
        id: "tt-cycle",
        title: "The sixteen-beat cycle",
        blurb: "Matra, vibhag, sam, khali",
        steps: [
          { k: "read", title: "Taal is a cycle", body: "A taal is a cycle of beats (matras) that repeats. Teentaal has 16 matras in four vibhags of four. The first beat is sam, where phrases land. The cycle is marked with claps (taali) on matras 1, 5 and 13, and a wave (khali) on 9." },
          { k: "quiz", q: "How many matras are in teentaal?", opts: ["12", "16", "10", "7"], a: 1, why: "16: four vibhags of four." },
          { k: "quiz", q: "On which matra is the khali?", opts: ["1", "5", "9", "13"], a: 2, why: "Matra 9 is khali, the wave, which tells you the second half of the cycle has begun." },
          { k: "quiz", q: "What is sam?", opts: ["The loudest beat", "The first matra, where phrases land", "The last matra", "A tabla stroke"], a: 1, why: "Sam is matra 1. Musicians build every phrase to arrive there." },
          { k: "riyaz", title: "Bhupali aroh on sam", body: "Wait for sam, then sing. Count the vibhags with your hand.", ragaId: "bhupali", exerciseId: "aroh", minutes: 5, settings: { mode: "call", bpm: 70, onSam: true, after: "repeat", taalId: "teentaal" } },
        ],
      },
    ],
  },
  {
    id: "ear1",
    title: "Ear: name the swar",
    blurb: "Hear it, know it",
    lessons: [
      { id: "ear1-a", title: "Lower half", blurb: "Sa to Pa", steps: [{ k: "ear", title: "Sa to Pa", pool: [S, R, G, M, P], count: 8 }] },
      { id: "ear1-b", title: "Whole saptak", blurb: "All seven", steps: [{ k: "ear", title: "All seven swars", pool: [S, R, G, M, P, D, N], count: 10 }] },
    ],
  },
];

// ------------------------------------------------------------- level 2

const L2: Module[] = [
  {
    id: "vikrit",
    title: "Komal and tivra swars",
    blurb: "The five altered notes",
    lessons: [
      {
        id: "komal-rg",
        title: "Komal Re and Ga",
        blurb: "Softer, lower",
        steps: [
          { k: "read", title: "Komal means soft", body: "Re, Ga, Dha and Ni each have a komal (flat) form, a half step lower. Ma has a tivra (sharp) form, a half step higher. With Sa and Pa that makes twelve swars. Ragas choose which ones they use." },
          { k: "listen", title: "Shuddh Re, then komal Re", notes: [S, R, S, r], gap: 0.9 },
          { k: "quiz", q: "Komal Re or shuddh Re?", play: [S, r], opts: ["Komal Re", "Shuddh Re"], a: 0, why: "Komal Re sits very close to Sa. Bhairav and Todi are built on it." },
          { k: "quiz", q: "And this one?", play: [S, g], opts: ["Komal Ga", "Shuddh Ga"], a: 0, why: "Komal Ga gives Kafi and Bhimpalasi their colour." },
          { k: "sing", title: "Sa, komal Re, Ga", body: "As in Bhairav: Sa, komal Re, shuddh Ga.", notes: [S, r, G], hold: 1 },
        ],
      },
      {
        id: "komal-dn",
        title: "Komal Dha, Ni and tivra Ma",
        blurb: "The rest of the twelve",
        steps: [
          { k: "listen", title: "Shuddh Ma, then tivra Ma", notes: [G, M, G, m], gap: 0.9 },
          { k: "quiz", q: "Shuddh or tivra Ma?", play: [S, m], opts: ["Tivra Ma", "Shuddh Ma"], a: 0, why: "Tivra Ma is the brightest note of Yaman." },
          { k: "sing", title: "Ga, tivra Ma, Pa", notes: [G, m, P], hold: 1 },
          { k: "sing", title: "Pa, komal Dha, Pa", notes: [P, d, P], hold: 1 },
          { k: "ear", title: "All twelve", pool: [S, r, R, g, G, M, m, P, d, D, n, N], count: 8 },
        ],
      },
    ],
  },
  {
    id: "dugun",
    title: "Alankars at dugun",
    blurb: "Double speed, same control",
    lessons: [
      {
        id: "dugun-1",
        title: "Thah and dugun",
        blurb: "One note per beat, then two",
        steps: [
          { k: "read", title: "Laykari", body: "Thah (ekgun) is one note per matra. Dugun is two, tigun three, chaugun four. The taal does not get faster: you fit more notes into each beat. Speed without control is noise, so move up only when every note is in sur." },
          { k: "quiz", q: "At dugun in teentaal, how many notes fit in one cycle?", opts: ["16", "32", "48", "64"], a: 1, why: "Two per matra × 16 matras = 32." },
          { k: "riyaz", title: "Ekgun to dugun", body: "The aroh once slow, once at double speed.", ragaId: "bilawal", exerciseId: "laya-dugun", minutes: 5, settings: { mode: "call", bpm: 60, after: "repeat" } },
          { k: "riyaz", title: "Alankar at speed", body: "Sa Re Ga Ma Ga Re, letting the trainer speed up as you hold sur.", ragaId: "bilawal", exerciseId: "a-srgmgr", minutes: 6, settings: { mode: "call", bpm: 80, after: "repeat", speedUp: 4, speedMax: 120 } },
        ],
      },
    ],
  },
  { id: "yaman", title: "Raag Yaman", blurb: "Tivra Ma and the evening's first raga", lessons: ragaLessons("yaman") },
  { id: "bhairav", title: "Raag Bhairav", blurb: "Komal Re and Dha, dawn's gravity", lessons: ragaLessons("bhairav") },
  {
    id: "aalap",
    title: "Aalap: badhat and nyas",
    blurb: "Unfolding a raga slowly",
    lessons: [
      {
        id: "aalap-1",
        title: "Growing the raga",
        blurb: "Badhat, one note further each time",
        steps: [
          { k: "read", title: "Aalap", body: "Aalap is slow, unmetred exploration of a raga. In badhat, each phrase goes one note further than the last, resting (nyas) on its final note. You reveal the raga a little at a time, the way a painter builds a picture." },
          { k: "listen", title: "A badhat in Yaman", notes: [-1, R, S, -1, R, G, R, S, -1, R, G, m, G, R, S], gap: 0.55 },
          { k: "quiz", q: "What is nyas?", opts: ["A fast run", "A note you rest on", "A tabla stroke", "The fifth note"], a: 1, why: "Nyas is a resting note: the end of a phrase, held." },
          { k: "riyaz", title: "Badhat in Yaman", body: "Each line goes one note further. Rest on the last note of every line.", ragaId: "yaman", exerciseId: "aalap-badhat", minutes: 6, settings: { mode: "call", bpm: 50, after: "repeat" } },
        ],
      },
    ],
  },
  {
    id: "taan1",
    title: "Sargam taans",
    blurb: "Fast, clean runs",
    lessons: [
      {
        id: "taan-sapaat",
        title: "Sapaat taan",
        blurb: "Straight up, straight down",
        steps: [
          { k: "read", title: "Taans", body: "Taans are fast passages, sung in akaar (on \"aa\") or sargam. The sapaat taan is the plainest: straight up and straight down. Learn it slowly in sur first; speed comes on its own." },
          { k: "riyaz", title: "Sapaat in Yaman", body: "Starts slow and speeds up only while you're in sur.", ragaId: "yaman", exerciseId: "taan-sapaat", minutes: 6, settings: { mode: "call", bpm: 70, after: "repeat", speedUp: 4, speedMax: 110 } },
          { k: "riyaz", title: "Koot taan", body: "Three up, one back: the first zigzag.", ragaId: "yaman", exerciseId: "taan-koot", minutes: 5, settings: { mode: "call", bpm: 70, after: "repeat" } },
        ],
      },
    ],
  },
];

// ------------------------------------------------------------- level 3

const L3: Module[] = [
  {
    id: "kharaj",
    title: "Kharaj sadhana",
    blurb: "Depth and stability from the low notes",
    lessons: [
      {
        id: "kharaj-1",
        title: "Into the mandra saptak",
        blurb: "Long notes below Sa",
        steps: [
          { k: "read", title: "Kharaj riyaz", body: "Long, soft notes in the low register, often at dawn. Many gharanas treat it as the foundation: it builds breath, weight and a steady Sa. Never push; if the note cracks, go back up." },
          { k: "listen", title: "Sa, mandra Pa, mandra Sa", notes: [S, -5, -12], gap: 1.6 },
          { k: "sing", title: "Sing down to mandra Pa", notes: [S, -1, -3, -5], hold: 1.6 },
          { k: "riyaz", title: "Kharaj descent", body: "One note at a time, down and back. Ten minutes, soft and slow.", ragaId: "bilawal", exerciseId: "kharaj-descent", minutes: 10, settings: { mode: "along", bpm: 45, after: "repeat", range: "2" } },
        ],
      },
    ],
  },
  {
    id: "meru",
    title: "Merukhand",
    blurb: "Every ordering of a group of notes",
    lessons: [
      {
        id: "meru-1",
        title: "Orderings of three",
        blurb: "Sa Re Ga, Sa Ga Re, Re Sa Ga…",
        steps: [
          { k: "read", title: "Merukhand", body: "Merukhand (khandmeru) sings every permutation of a set of notes. Three notes give six orderings, four give twenty-four. Associated with the Indore gharana, it trains you to move freely in any direction within a raga." },
          { k: "quiz", q: "How many orderings do four notes have?", opts: ["8", "12", "16", "24"], a: 3, why: "4 × 3 × 2 × 1 = 24." },
          { k: "riyaz", title: "Merukhand of three in Marwa", body: "Slow, every note clear.", ragaId: "marwa", exerciseId: "meru-3", minutes: 6, settings: { mode: "call", bpm: 60, after: "next" } },
          { k: "riyaz", title: "Merukhand of four", body: "Twenty-four lines. Keep the pace even.", ragaId: "marwa", exerciseId: "meru-4", minutes: 8, settings: { mode: "call", bpm: 60, after: "next" } },
        ],
      },
    ],
  },
  {
    id: "gamak",
    title: "Gamak and chhoot taans",
    blurb: "Weight, leaps and ornament",
    lessons: [
      {
        id: "gamak-1",
        title: "Gamak",
        blurb: "Each note shaken from the one above",
        steps: [
          { k: "read", title: "Gamak", body: "A gamak oscillates forcefully into each note. It needs strength from the diaphragm, not the throat. Prepare with each note sung three times, evenly, before trying it at speed." },
          { k: "riyaz", title: "Gamak preparation", body: "Each note three times, evenly.", ragaId: "bhimpalasi", exerciseId: "gamak-prep", minutes: 6, settings: { mode: "call", bpm: 60, after: "repeat" } },
          { k: "riyaz", title: "Gamak taan", body: "Each note twice, fast.", ragaId: "bhimpalasi", exerciseId: "taan-gamak", minutes: 6, settings: { mode: "call", bpm: 70, after: "repeat", speedUp: 3, speedMax: 100 } },
          { k: "riyaz", title: "Chhoot taan", body: "Leap up, run down.", ragaId: "bhimpalasi", exerciseId: "taan-chhoot", minutes: 5, settings: { mode: "call", bpm: 70, after: "repeat" } },
        ],
      },
    ],
  },
  {
    id: "tihai",
    title: "Tihai on sam",
    blurb: "Three times, landing exactly",
    lessons: [
      {
        id: "tihai-1",
        title: "Landing a tihai",
        blurb: "Phrase × 3, last note on sam",
        steps: [
          { k: "read", title: "Tihai", body: "A tihai repeats a phrase three times with equal gaps so that its final note falls exactly on sam. It's one of the most satisfying moments in a performance, and pure arithmetic underneath." },
          { k: "quiz", q: "Where must a tihai's last note land?", opts: ["On khali", "On sam", "Anywhere", "On matra 8"], a: 1, why: "Sam: that's the whole point." },
          { k: "riyaz", title: "Tihai on the pakad", body: "Yaman, teentaal. Wait for sam, then sing the tihai.", ragaId: "yaman", exerciseId: "tihai-pakad", minutes: 6, settings: { mode: "call", bpm: 70, onSam: true, after: "repeat", taalId: "teentaal" } },
          { k: "riyaz", title: "Fast tihai", body: "Falling, in chaugun.", ragaId: "yaman", exerciseId: "tihai-fast", minutes: 5, settings: { mode: "call", bpm: 60, onSam: true, after: "repeat", taalId: "teentaal" } },
        ],
      },
    ],
  },
  { id: "todi", title: "Raag Todi", blurb: "Komal swars, morning intensity", lessons: ragaLessons("todi") },
  { id: "marwa", title: "Raag Marwa", blurb: "Sunset restlessness, no Pa", lessons: ragaLessons("marwa") },
  { id: "darbari", title: "Raag Darbari Kanada", blurb: "Night, andolit Ga and Dha", lessons: ragaLessons("darbari-kanada") },
  {
    id: "chaugun",
    title: "Laya at chaugun",
    blurb: "Four notes per beat",
    lessons: [
      {
        id: "chaugun-1",
        title: "The laya ladder",
        blurb: "Ekgun, dugun, tigun, chaugun",
        steps: [
          { k: "riyaz", title: "Laykari ladder", body: "The aroh in ekgun, then dugun, then chaugun, without the taal changing.", ragaId: "yaman", exerciseId: "laya-ladder", minutes: 8, settings: { mode: "call", bpm: 60, after: "repeat" } },
          { k: "ear", title: "Ear warm-down: all twelve", pool: [S, r, R, g, G, M, m, P, d, D, n, N], count: 10 },
        ],
      },
    ],
  },
];

export const LEVELS: Level[] = [
  { id: "shuruaat", name: "Shuruaat", en: "Beginner", blurb: "New to classical singing, or coming back after years away.", modules: L1 },
  { id: "abhyaas", name: "Abhyaas", en: "Intermediate", blurb: "You hold Sa, know a few ragas, and want real structure.", modules: L2 },
  { id: "sadhana", name: "Sadhana", en: "Advanced", blurb: "Performing or close to it. You want depth and speed.", modules: L3 },
];

export const levelById = (id: LevelId) => LEVELS.find((l) => l.id === id) ?? LEVELS[0];

export function allLessons(level: Level): { module: Module; lesson: Lesson }[] {
  return level.modules.flatMap((module) => module.lessons.map((lesson) => ({ module, lesson })));
}

export function findLesson(id: string): { level: Level; module: Module; lesson: Lesson } | null {
  for (const level of LEVELS) for (const module of level.modules) for (const lesson of module.lessons) if (lesson.id === id) return { level, module, lesson };
  return null;
}

export const lessonMinutes = (l: Lesson) =>
  Math.max(2, Math.round(l.steps.reduce((a, s) => a + (s.k === "riyaz" ? s.minutes : s.k === "ear" ? s.count * 0.25 : 0.6), 0)));
