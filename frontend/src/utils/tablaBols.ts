import { playSample } from "./sampleBank";

/**
 * The tabla bol vocabulary available in the app.
 *
 * Twelve of these are genuine, independently distinct recordings sourced
 * from the "Naad" project (see public/samples/CREDITS.txt) — one canonical
 * file per bol, shared everywhere so "Dha" is the same sound in every taal.
 *
 * Every other bol here isn't a separate real recording. In actual tabla
 * playing each one is either:
 *   - a close variant / alternate name of one of the twelve real strokes,
 *     with no independently distinct recording available (e.g. "Ghe" is
 *     just another spelling of "Ge"; "Din" is a softer "Dhin"); or
 *   - a composite bol: a short sequence of basic strokes played in quick
 *     succession or together, which is literally how it's performed on the
 *     tabla (e.g. "Tirakita" = Ti+Ra+Ki+Ta, "Dha" itself is Ta+Ge — the
 *     model this app follows for every other composite too).
 * Both kinds are built entirely out of the twelve real recordings —
 * nothing in this file is synthesized audio.
 */
export type RealBolName = "dha" | "dhin" | "dhit" | "dhun" | "ga" | "tin" | "ta" | "na" | "ge" | "ti" | "ke" | "tun";

export type BolName =
  | RealBolName
  | "tu"
  | "te"
  | "ra"
  | "re"
  | "din"
  | "ghe"
  | "gha"
  | "ka"
  | "ki"
  | "kat"
  | "dhi"
  | "tak"
  | "thap"
  | "kath"
  | "tete"
  | "tita"
  | "tirakita"
  | "dhere"
  | "kran"
  | "traka"
  | "gina"
  | "dhinna"
  | "gadi"
  | "gana"
  | "kita"
  | "taka"
  | "di"
  | "gi";

export const BOL_NAMES: BolName[] = [
  "dha",
  "dhin",
  "dhit",
  "dhun",
  "ga",
  "tin",
  "ta",
  "na",
  "ge",
  "ti",
  "ke",
  "tun",
  "tu",
  "te",
  "ra",
  "re",
  "din",
  "ghe",
  "gha",
  "ka",
  "ki",
  "kat",
  "dhi",
  "tak",
  "thap",
  "kath",
  "tete",
  "tita",
  "tirakita",
  "dhere",
  "kran",
  "traka",
  "gina",
  "dhinna",
  "gadi",
  "gana",
  "kita",
  "taka",
  "di",
  "gi",
];

export const BOL_LABELS: Record<BolName, string> = {
  dha: "Dha",
  dhin: "Dhin",
  dhit: "Dhit",
  dhun: "Dhun",
  ga: "Ga",
  tin: "Tin",
  ta: "Ta",
  na: "Na",
  ge: "Ge",
  ti: "Ti",
  ke: "Ke",
  tun: "Tun",
  tu: "Tu",
  te: "Te",
  ra: "Ra",
  re: "Re",
  din: "Din",
  ghe: "Ghe",
  gha: "Gha",
  ka: "Ka",
  ki: "Ki",
  kat: "Kat",
  dhi: "Dhi",
  tak: "Tak",
  thap: "Thap",
  kath: "Kath",
  tete: "Tete",
  tita: "Tita",
  tirakita: "Tirakita",
  dhere: "Dhere",
  kran: "Kran",
  traka: "Traka",
  gina: "Gina",
  dhinna: "Dhinna",
  gadi: "Gadi",
  gana: "Gana",
  kita: "Kita",
  taka: "Taka",
  di: "Di",
  gi: "Gi",
};

export const REAL_BOL_FILES: Record<RealBolName, string> = {
  dha: "/samples/tabla/dha1.wav",
  dhin: "/samples/tabla/dhin1.wav",
  dhit: "/samples/tabla/dhit1.wav",
  dhun: "/samples/tabla/dhun1.wav",
  ga: "/samples/tabla/ga1.wav",
  tin: "/samples/tabla/tin1.wav",
  ta: "/samples/tabla/ta2.wav",
  na: "/samples/tabla/na1.wav",
  ge: "/samples/tabla/ge1.wav",
  ti: "/samples/tabla/ti1.wav",
  ke: "/samples/tabla/ke1.wav",
  tun: "/samples/tabla/tun1.wav",
};

export interface BolStroke {
  real: RealBolName;
  offsetSeconds: number;
  gain?: number;
}

/** One or more real strokes (with relative timing) that make up each bol. */
export const BOL_STROKES: Record<BolName, BolStroke[]> = {
  dha: [{ real: "dha", offsetSeconds: 0 }],
  dhin: [{ real: "dhin", offsetSeconds: 0 }],
  dhit: [{ real: "dhit", offsetSeconds: 0 }],
  dhun: [{ real: "dhun", offsetSeconds: 0 }],
  ga: [{ real: "ga", offsetSeconds: 0 }],
  tin: [{ real: "tin", offsetSeconds: 0 }],
  ta: [{ real: "ta", offsetSeconds: 0 }],
  na: [{ real: "na", offsetSeconds: 0 }],
  ge: [{ real: "ge", offsetSeconds: 0 }],
  ti: [{ real: "ti", offsetSeconds: 0 }],
  ke: [{ real: "ke", offsetSeconds: 0 }],
  tun: [{ real: "tun", offsetSeconds: 0 }],

  // Close variants of a real stroke — no independently distinct recording.
  tu: [{ real: "tun", offsetSeconds: 0 }],
  te: [{ real: "ti", offsetSeconds: 0 }],
  ra: [{ real: "ke", offsetSeconds: 0 }],
  re: [{ real: "ke", offsetSeconds: 0 }],
  din: [{ real: "dhin", offsetSeconds: 0 }],
  ghe: [{ real: "ge", offsetSeconds: 0 }],
  gha: [{ real: "ge", offsetSeconds: 0 }],
  ka: [{ real: "ke", offsetSeconds: 0 }],
  ki: [{ real: "ke", offsetSeconds: 0 }],
  kat: [{ real: "ke", offsetSeconds: 0 }],
  dhi: [{ real: "dhin", offsetSeconds: 0 }],
  di: [{ real: "dhin", offsetSeconds: 0 }],
  gi: [{ real: "ge", offsetSeconds: 0 }],

  // Composite bols — real strokes struck together or in quick succession.
  tak: [
    { real: "ta", offsetSeconds: 0 },
    { real: "ke", offsetSeconds: 0 },
  ],
  thap: [
    { real: "ta", offsetSeconds: 0 },
    { real: "ge", offsetSeconds: 0 },
  ],
  kath: [
    { real: "ke", offsetSeconds: 0 },
    { real: "ta", offsetSeconds: 0.05 },
  ],
  tete: [
    { real: "ti", offsetSeconds: 0 },
    { real: "ti", offsetSeconds: 0.09 },
  ],
  tita: [
    { real: "ti", offsetSeconds: 0 },
    { real: "ta", offsetSeconds: 0.09 },
  ],
  tirakita: [
    { real: "ti", offsetSeconds: 0 },
    { real: "ke", offsetSeconds: 0.07 },
    { real: "ke", offsetSeconds: 0.14 },
    { real: "ta", offsetSeconds: 0.21 },
  ],
  dhere: [
    { real: "dhin", offsetSeconds: 0 },
    { real: "ke", offsetSeconds: 0.1 },
  ],
  kran: [
    { real: "ke", offsetSeconds: 0 },
    { real: "ge", offsetSeconds: 0 },
  ],
  traka: [
    { real: "ta", offsetSeconds: 0 },
    { real: "ke", offsetSeconds: 0.07 },
    { real: "ke", offsetSeconds: 0.14 },
  ],
  gina: [
    { real: "ge", offsetSeconds: 0 },
    { real: "na", offsetSeconds: 0.09 },
  ],
  dhinna: [
    { real: "dhin", offsetSeconds: 0 },
    { real: "na", offsetSeconds: 0.1 },
  ],
  gadi: [
    { real: "ga", offsetSeconds: 0 },
    { real: "dhin", offsetSeconds: 0.09 },
  ],
  gana: [
    { real: "ga", offsetSeconds: 0 },
    { real: "na", offsetSeconds: 0.09 },
  ],
  kita: [
    { real: "ke", offsetSeconds: 0 },
    { real: "ta", offsetSeconds: 0.07 },
  ],
  taka: [
    { real: "ta", offsetSeconds: 0 },
    { real: "ke", offsetSeconds: 0.07 },
  ],
};

/** True for the twelve independently distinct recordings only. */
export function isRealBol(bol: BolName): boolean {
  return BOL_STROKES[bol].length === 1 && BOL_STROKES[bol][0].offsetSeconds === 0 && BOL_STROKES[bol][0].real === bol;
}

/** True for bols built from more than one real stroke. */
export function isCompositeBol(bol: BolName): boolean {
  return BOL_STROKES[bol].length > 1;
}

/** The real bol files that need to be preloaded to play a given bol. */
export function realBolsFor(bol: BolName): RealBolName[] {
  return Array.from(new Set(BOL_STROKES[bol].map((s) => s.real)));
}

/**
 * Plays a bol (real, alias, or composite) by scheduling one or more of the
 * already-loaded real-stroke buffers at the right relative offsets.
 * `playbackRate` is also used to scale those offsets, so a pitched-up/down
 * composite still sounds like one coherent stroke rather than drifting out
 * of sync with the pitch change.
 */
export function playBol(
  ctx: AudioContext,
  destination: AudioNode,
  buffers: Partial<Record<RealBolName, AudioBuffer>>,
  bol: BolName,
  startTime: number,
  playbackRate = 1,
  gain = 1
): void {
  for (const stroke of BOL_STROKES[bol]) {
    const buffer = buffers[stroke.real];
    if (!buffer) continue;
    const offset = stroke.offsetSeconds / playbackRate;
    playSample(ctx, destination, buffer, startTime + offset, playbackRate, gain * (stroke.gain ?? 1));
  }
}
