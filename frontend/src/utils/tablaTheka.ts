import type { TaalDef } from "../types/analysis";
import type { BolName } from "./tablaBols";

/** Generic sam/taali/khali/matra accent click, used when a taal has no
 * verified theka (`taal.bols` is null) — the taal library itself is the
 * single source of truth for verified thekas (see backend
 * KNOWN_TAALS/TaalDef.bols); this file never invents one. "Dhi", "Tu" and
 * "Ka" are close variants of Dhin/Tun/Ke (see tablaBols.ts) rather than
 * independently distinct recordings. */
export const FALLBACK_BOLS: Record<"sam" | "taali" | "khali" | "matra", BolName> = {
  sam: "dha",
  taali: "tin",
  khali: "ge",
  matra: "ta",
};

export function matraKind(taal: TaalDef, matra: number): "sam" | "taali" | "khali" | "matra" {
  if (matra === 1) return "sam";
  if (taal.khali.includes(matra)) return "khali";
  if (taal.taali.includes(matra)) return "taali";
  return "matra";
}

export function accentGain(taal: TaalDef, matra: number): number {
  const kind = matraKind(taal, matra);
  return kind === "sam" ? 1.0 : kind === "taali" ? 0.85 : kind === "khali" ? 0.6 : 0.75;
}

/** The bol for one matra of a taal (1-indexed) — its verified theka stroke
 * if the taal has one, else the generic sam/taali/khali/matra accent click. */
export function bolForMatra(taal: TaalDef, matra: number): BolName {
  const bol = taal.bols?.[matra - 1];
  return (bol as BolName | undefined) ?? FALLBACK_BOLS[matraKind(taal, matra)];
}
