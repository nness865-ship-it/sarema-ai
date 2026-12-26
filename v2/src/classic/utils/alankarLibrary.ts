import { createNamedTextStore, type NamedText } from "./namedTextStore";

/** Named, favorited alankar patterns saved from the alankar generator —
 * same storage shape as saved swara phrases, its own collection since an
 * alankar favorite isn't the same kind of saved item as a general phrase. */
export type SavedAlankar = NamedText;

const store = createNamedTextStore("sarema:alankars");

export const loadAlankars = store.load;
export const saveAlankar = store.save;
export const deleteAlankar = store.delete;
export const duplicateAlankar = store.duplicate;
