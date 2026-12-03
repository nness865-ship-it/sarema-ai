import { beforeEach, describe, expect, it } from "vitest";
import { deleteAlankar, duplicateAlankar, loadAlankars, saveAlankar } from "../alankarLibrary";
import { deletePhrase, duplicatePhrase, loadPhrases, savePhrase } from "../phraseLibrary";
import { deleteComposition, duplicateComposition, loadCompositions, saveComposition } from "../bolCompositionLibrary";
import type { NamedText } from "../namedTextStore";

/**
 * alankarLibrary, phraseLibrary, and bolCompositionLibrary are each a thin
 * createNamedTextStore("some-key") wrapper with no logic of their own - the
 * one real risk they carry is a copy-paste storage-key collision (one
 * wrapper accidentally reusing another's key), which would silently mix a
 * learner's saved alankars, phrases, and bol compositions together. These
 * tests exercise all three through their real exported functions against
 * real localStorage to catch exactly that.
 */

function makeEntry(name: string): NamedText {
  const now = Date.now();
  return { id: crypto.randomUUID(), name, tags: [], text: "S R G M", createdAt: now, updatedAt: now };
}

describe("saved library isolation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("each library starts empty", () => {
    expect(loadAlankars()).toEqual([]);
    expect(loadPhrases()).toEqual([]);
    expect(loadCompositions()).toEqual([]);
  });

  it("saving to one library does not appear in another", () => {
    saveAlankar(makeEntry("my alankar"));
    expect(loadAlankars()).toHaveLength(1);
    expect(loadPhrases()).toHaveLength(0);
    expect(loadCompositions()).toHaveLength(0);
  });

  it("all three libraries can hold entries of the same name simultaneously without colliding", () => {
    saveAlankar(makeEntry("Yaman practice"));
    savePhrase(makeEntry("Yaman practice"));
    saveComposition(makeEntry("Yaman practice"));

    expect(loadAlankars()).toHaveLength(1);
    expect(loadPhrases()).toHaveLength(1);
    expect(loadCompositions()).toHaveLength(1);
  });

  it("deleting from one library leaves the others untouched", () => {
    const alankar = makeEntry("alankar one");
    savePhrase(makeEntry("phrase one"));
    saveComposition(makeEntry("composition one"));
    saveAlankar(alankar);

    deleteAlankar(alankar.id);

    expect(loadAlankars()).toHaveLength(0);
    expect(loadPhrases()).toHaveLength(1);
    expect(loadCompositions()).toHaveLength(1);
  });

  it("duplicating in one library does not add to the others", () => {
    const phrase = makeEntry("phrase one");
    savePhrase(phrase);
    saveAlankar(makeEntry("alankar one"));

    duplicatePhrase(phrase.id);

    expect(loadPhrases()).toHaveLength(2);
    expect(loadAlankars()).toHaveLength(1);
  });

  it("each library's duplicate produces a distinctly-named, distinctly-id'd copy", () => {
    const composition = makeEntry("tukda one");
    saveComposition(composition);
    const items = duplicateComposition(composition.id);
    const copy = items.find((i) => i.id !== composition.id)!;
    expect(copy.name).toBe("tukda one (copy)");
    expect(copy.id).not.toBe(composition.id);
  });
});
