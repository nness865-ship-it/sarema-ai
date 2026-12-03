import { beforeEach, describe, expect, it } from "vitest";
import { addSrsItem, dueSrsItems, loadSrsItems, removeSrsItem, reviewSrsItem, setSrsPaused } from "../spacedRepetition";

describe("spaced repetition (simplified SM-2)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("adds a new item, due immediately, and is idempotent on the same id", () => {
    const now = Date.now();
    const items = addSrsItem("pakad", "Yaman", "Yaman pakad", "Sing the pakad", "N R G M(t) D N S'");
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe("pakad:Yaman");
    expect(items[0].interval).toBe(0);
    expect(items[0].ease).toBe(2.5);
    expect(items[0].dueAt).toBeGreaterThanOrEqual(now);

    const again = addSrsItem("pakad", "Yaman", "Yaman pakad", "Sing the pakad", "N R G M(t) D N S'");
    expect(again).toHaveLength(1);
  });

  it("surfaces only due, unpaused items", () => {
    addSrsItem("glossary", "Sam", "Sam", "What is sam?", "The first beat of a taal cycle");
    const [item] = loadSrsItems();

    expect(dueSrsItems()).toHaveLength(1);

    setSrsPaused(item.id, true);
    expect(dueSrsItems()).toHaveLength(0);

    setSrsPaused(item.id, false);
    expect(dueSrsItems()).toHaveLength(1);
  });

  it("removes an item by id", () => {
    addSrsItem("theka", "Teentaal", "Teentaal theka", "Recite the theka", "Dha Dhin Dhin Dha...");
    const [item] = loadSrsItems();
    removeSrsItem(item.id);
    expect(loadSrsItems()).toHaveLength(0);
  });

  it("a lapse (grade 0) resets the interval and shrinks ease, due again soon", () => {
    addSrsItem("pakad", "Bhupali", "Bhupali pakad", "Sing it", "G R S D S");
    const [item] = loadSrsItems();
    const now = Date.now();

    const [after] = reviewSrsItem(item.id, 0);
    expect(after.interval).toBe(0);
    expect(after.ease).toBeCloseTo(2.3);
    expect(after.dueAt).toBeGreaterThan(now);
    expect(after.dueAt).toBeLessThan(now + 11 * 60 * 1000);
  });

  it("grows the interval through the 0 -> 1 -> 3 -> ease*interval sequence on good recall", () => {
    addSrsItem("pakad", "Bhairav", "Bhairav pakad", "Sing it", "S r G M P d N S'");
    const id = loadSrsItems()[0].id;

    let [item] = reviewSrsItem(id, 2); // good, interval 0 -> 1
    expect(item.interval).toBe(1);
    expect(item.ease).toBe(2.5);

    [item] = reviewSrsItem(id, 2); // good, interval 1 -> 3
    expect(item.interval).toBe(3);

    [item] = reviewSrsItem(id, 2); // good, interval 3 -> round(3 * 2.5) = 8
    expect(item.interval).toBe(8);
  });

  it("an easy grade (3) raises ease and a hard grade (1) lowers it, within the 1.3 floor", () => {
    addSrsItem("pakad", "Darbari", "Darbari pakad", "Sing it", "S R g M P d n S'");
    const id = loadSrsItems()[0].id;

    let [item] = reviewSrsItem(id, 3);
    expect(item.ease).toBeCloseTo(2.65);

    for (let i = 0; i < 20; i++) {
      [item] = reviewSrsItem(id, 1);
    }
    expect(item.ease).toBeCloseTo(1.3);
  });
});
