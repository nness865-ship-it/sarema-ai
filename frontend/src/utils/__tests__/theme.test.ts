import { beforeEach, describe, expect, it } from "vitest";
import { applyTheme, loadTheme, setTheme, THEMES } from "../theme";

const THEME_KEY = "sarema:theme";

describe("theme", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  it("defaults to midnight when nothing is stored", () => {
    expect(loadTheme()).toBe("midnight");
  });

  it("loads a validly stored theme id", () => {
    localStorage.setItem(THEME_KEY, "noir");
    expect(loadTheme()).toBe("noir");
  });

  it("falls back to the default for an unrecognized stored value, rather than trusting it blindly", () => {
    localStorage.setItem(THEME_KEY, "some-theme-that-was-removed");
    expect(loadTheme()).toBe("midnight");
  });

  it("every theme in the registry has a valid id, name, and 3-color swatch", () => {
    for (const theme of THEMES) {
      expect(theme.id).toBeTruthy();
      expect(theme.name).toBeTruthy();
      expect(theme.swatch).toHaveLength(3);
    }
  });

  it("applyTheme sets the data-theme attribute on <html>", () => {
    applyTheme("ailab");
    expect(document.documentElement.getAttribute("data-theme")).toBe("ailab");
  });

  it("setTheme both applies the attribute and persists the choice", () => {
    setTheme("minimal");
    expect(document.documentElement.getAttribute("data-theme")).toBe("minimal");
    expect(localStorage.getItem(THEME_KEY)).toBe("minimal");
    expect(loadTheme()).toBe("minimal");
  });
});
