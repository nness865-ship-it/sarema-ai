/**
 * Ch.39: generic Needleman-Wunsch-style alignment with backtrace, used to
 * line up a learner's detected swar sequence against a reference phrase's
 * note sequence. Deliberately NOT a single similarity score — the point is
 * to recover which positions match, substitute, or are missing/extra, so
 * the caller can describe specific divergences instead of one number that
 * would overstate how precise this comparison actually is (it only knows
 * about swar identity and order, nothing about timing, tone, or ornament).
 */
export type AlignOp = "match" | "substitute" | "insert" | "delete";

export interface AlignStep {
  op: AlignOp;
  a: string | null; // null when this step consumes no element of `a` (an insertion of b)
  b: string | null; // null when this step consumes no element of `b` (a deletion relative to b)
}

export function alignSequences(a: string[], b: string[]): AlignStep[] {
  const n = a.length;
  const m = b.length;
  const cost: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) cost[i][0] = i;
  for (let j = 0; j <= m; j++) cost[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (a[i - 1] === b[j - 1]) {
        cost[i][j] = cost[i - 1][j - 1];
      } else {
        cost[i][j] = 1 + Math.min(cost[i - 1][j - 1], cost[i - 1][j], cost[i][j - 1]);
      }
    }
  }

  const steps: AlignStep[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      steps.push({ op: "match", a: a[i - 1], b: b[j - 1] });
      i--;
      j--;
    } else if (i > 0 && j > 0 && cost[i][j] === cost[i - 1][j - 1] + 1) {
      steps.push({ op: "substitute", a: a[i - 1], b: b[j - 1] });
      i--;
      j--;
    } else if (i > 0 && cost[i][j] === cost[i - 1][j] + 1) {
      steps.push({ op: "insert", a: a[i - 1], b: null });
      i--;
    } else {
      steps.push({ op: "delete", a: null, b: b[j - 1] });
      j--;
    }
  }
  return steps.reverse();
}
