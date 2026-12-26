import type { MusicNote } from "./musicModel";
import { SWAR_SHORT_MAP } from "./swarShorts";

/**
 * Ch.32: "flag likely raga-grammar conflicts as a note for the learner's
 * judgment, never as a hard block — composition sometimes deliberately
 * stretches grammar." Checks which notes in a phrase aren't in a raga's
 * own aroh+avroh note set (the only grammar data this app actually has —
 * no claim beyond that) and returns their display names, deduplicated.
 * Never blocks anything; the caller only ever shows this as an advisory.
 */
export function findGrammarConflicts(items: MusicNote[], allowedShorts: Set<string>): string[] {
  const conflicts = new Set<string>();
  for (const item of items) {
    if (!item.short) continue;
    if (!allowedShorts.has(item.short)) {
      conflicts.add(SWAR_SHORT_MAP[item.short]?.display ?? item.short);
    }
  }
  return Array.from(conflicts);
}
