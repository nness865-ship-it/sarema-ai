const KEY = "sarema:guru_session_id";

// Held only if localStorage is unavailable, so every tab still gets its own
// random id for the lifetime of the page instead of all falling back to one
// shared constant (which would mean every such visitor sees the same Guru
// chat history, goals, and linked recording as every other one).
let inMemoryFallbackId: string | null = null;

/** A per-browser anonymous id for the Guru chat — this app has no login, so
 * conversation history and practice progress are keyed by this instead. */
export function getGuruSessionId(): string {
  try {
    const existing = localStorage.getItem(KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    if (!inMemoryFallbackId) inMemoryFallbackId = crypto.randomUUID();
    return inMemoryFallbackId;
  }
}
