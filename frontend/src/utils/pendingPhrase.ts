/**
 * Hand-off point for any tool that generates a swara phrase and wants it
 * opened in the phrase editor (Ch.8's "built anywhere, openable everywhere"
 * promise) — the alankar generator, taan builder, raga pakad, or a future
 * Guru suggestion. Same pattern as pendingChatTaal.ts: localStorage instead
 * of shared React state, since the producer and the editor are unrelated
 * components that may not even be mounted at the same time.
 */
const KEY = "sarema:pending_phrase";

export interface PendingPhrase {
  text: string;
  name?: string;
  createdAt: number;
}

export function setPendingPhrase(text: string, name?: string): void {
  try {
    const payload: PendingPhrase = { text, name, createdAt: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    // best-effort only
  }
}

export function getPendingPhrase(): PendingPhrase | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingPhrase;
  } catch {
    return null;
  }
}

export function clearPendingPhrase(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
