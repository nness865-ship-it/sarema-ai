import { createNamedTextStore, type NamedText } from "./namedTextStore";

/** Named, tagged tabla compositions (kayda/rela/tukda) saved from the bol
 * notation editor — same storage shape as saved swara phrases (Ch.19: "a
 * tabla composition can be entered, played back, saved, and shared the
 * same way a melodic phrase is"), just a separate collection since a bol
 * sequence and a swara phrase aren't the same kind of saved item to a
 * learner browsing their own library. */
export type SavedComposition = NamedText;

const store = createNamedTextStore("sarema:bol_compositions");

export const loadCompositions = store.load;
export const saveComposition = store.save;
export const deleteComposition = store.delete;
export const duplicateComposition = store.duplicate;
