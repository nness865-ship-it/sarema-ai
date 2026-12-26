/**
 * Versioned local persistence for settings and small user data.
 * Every key is namespaced, every value carries a schema version, and a
 * failed read never throws: it returns the fallback.
 */

const NS = "sarema2:";

interface Envelope<T> {
  v: number;
  data: T;
}

export function load<T extends object>(key: string, fallback: T, version = 1): T {
  try {
    const raw = localStorage.getItem(NS + key);
    if (!raw) return fallback;
    const env = JSON.parse(raw) as Envelope<T>;
    if (env.v !== version) return fallback;
    return { ...fallback, ...env.data } as T;
  } catch {
    return fallback;
  }
}

export function save<T extends object>(key: string, data: T, version = 1): void {
  try {
    localStorage.setItem(NS + key, JSON.stringify({ v: version, data } satisfies Envelope<T>));
  } catch {
    /* quota or private mode: settings simply won't persist */
  }
}
