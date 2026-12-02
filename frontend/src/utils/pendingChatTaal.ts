import type { BuiltTaalMatra } from "../types/analysis";

/**
 * Hand-off point between the Guru chat (which can build a taal structure via
 * the build_custom_taal tool) and the Custom Taal Builder (a separate page).
 * The chat can't apply the result directly since it doesn't share React
 * state with the builder, so it stashes the built structure here and the
 * builder picks it up next time it's visited.
 */
const KEY = "sarema:pending_chat_taal";

export interface PendingChatTaal {
  matras: BuiltTaalMatra[];
  createdAt: number;
}

export function setPendingChatTaal(matras: BuiltTaalMatra[]): void {
  try {
    const payload: PendingChatTaal = { matras, createdAt: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    // best-effort only
  }
}

export function getPendingChatTaal(): PendingChatTaal | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingChatTaal;
  } catch {
    return null;
  }
}

export function clearPendingChatTaal(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
