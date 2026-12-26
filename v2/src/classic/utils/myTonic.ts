const KEY = "sarema:my_sa_hz";

/** Fired on window whenever the Sa changes, so live tools (e.g. sur feedback) can follow it. */
export const SA_CHANGED_EVENT = "sarema:sa-changed";

/**
 * Remembers the Sa a user has manually corrected to, so they don't have to
 * retype it on every upload. Per-browser (localStorage), not tied to a
 * specific recording — intended as "my usual Sa", since a given performer's
 * tonic tends to be the same across their own recordings.
 */
export function getRememberedSa(): number | null {
  try {
    const raw = localStorage.getItem(KEY);
    const n = raw ? parseFloat(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function rememberSa(hz: number): void {
  try {
    localStorage.setItem(KEY, String(hz));
  } catch {
    // best-effort only (private browsing, storage disabled, etc.)
  }
  try {
    window.dispatchEvent(new CustomEvent(SA_CHANGED_EVENT, { detail: { hz } }));
  } catch {
    // non-browser (tests) — nothing is listening anyway
  }
}
