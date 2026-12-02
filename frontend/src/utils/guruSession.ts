const KEY = "sarema:guru_session_id";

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
    return "anonymous";
  }
}
