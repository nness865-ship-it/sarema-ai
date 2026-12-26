/** Ch.52: "make every save's success or failure visible — never let work
 * silently disappear." localStorage writes essentially always succeed, so
 * the thing actually worth surfacing app-wide is FAILURE (a full quota, a
 * private-browsing mode that blocks storage, etc.) — a save's success is
 * already visible as the item appearing in its own list. This is a tiny
 * global event bus so any store can report a failure without every
 * consuming component needing its own toast plumbing. */
export interface SaveFeedbackDetail {
  ok: boolean;
  message: string;
}

export function reportSaveFailure(message: string): void {
  window.dispatchEvent(new CustomEvent<SaveFeedbackDetail>("sarema:save-feedback", { detail: { ok: false, message } }));
}
