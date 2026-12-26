/** Ch.50: a lesson's "launch the relevant tool" practice task can send the
 * learner to the Guru with a specific question pre-filled, so they don't
 * have to retype what the lesson already told them to ask. Same
 * localStorage hand-off pattern as pendingChatTaal.ts/pendingPhrase.ts. */
const KEY = "sarema:pending_guru_prompt";

export function setPendingGuruPrompt(text: string): void {
  try {
    localStorage.setItem(KEY, text);
  } catch {
    // best-effort only
  }
}

export function consumePendingGuruPrompt(): string | null {
  try {
    const text = localStorage.getItem(KEY);
    if (text) localStorage.removeItem(KEY);
    return text;
  } catch {
    return null;
  }
}
