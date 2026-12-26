import { createNamedTextStore, type NamedText } from "./namedTextStore";

/** Named, tagged swara phrases saved from Riyaz Studio's phrase editor. */
export type SavedPhrase = NamedText;

const store = createNamedTextStore("sarema:phrases");

export const loadPhrases = store.load;
export const savePhrase = store.save;
export const deletePhrase = store.delete;
export const duplicatePhrase = store.duplicate;
