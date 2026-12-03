/** Centralized theme registry — the single place that knows which themes
 * exist and what they're called. Switching a theme is just setting
 * data-theme on <html>; every page already reads colors through the
 * --sarema-* CSS variables (see index.css), so nothing else needs to change
 * for a new page to support every theme. */
export type ThemeId = "midnight" | "ivory" | "mehfil" | "ailab" | "minimal" | "noir";

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  swatch: [string, string, string]; // background, surface, accent — for a small preview chip
}

export const THEMES: ThemeOption[] = [
  { id: "midnight", name: "Midnight Studio", description: "Charcoal, champagne gold, ivory — the default.", swatch: ["#11110f", "#201f1b", "#c9a24b"] },
  { id: "ivory", name: "Classical Ivory", description: "Cream and paper white with a burgundy-gold accent.", swatch: ["#f7f2e7", "#f0e9d8", "#9c6b2e"] },
  { id: "mehfil", name: "Royal Mehfil", description: "Deep emerald surfaces with antique gold and wine.", swatch: ["#0e1713", "#1c2b22", "#b8923f"] },
  { id: "ailab", name: "Modern AI Lab", description: "Cool navy surfaces with violet and cyan accents.", swatch: ["#0d0f1a", "#1b1f38", "#8b7ff0"] },
  { id: "minimal", name: "Pure Minimal", description: "Light neutral surfaces, low visual noise.", swatch: ["#fafafa", "#f2f2f0", "#5a5650"] },
  { id: "noir", name: "Obsidian Noir", description: "True black canvas, one restrained pale-blue accent.", swatch: ["#000000", "#121212", "#a3cfff"] },
];

const THEME_KEY = "sarema:theme";
const DEFAULT_THEME: ThemeId = "midnight";

export function loadTheme(): ThemeId {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored && THEMES.some((t) => t.id === stored)) return stored as ThemeId;
  } catch {
    // fall through to default
  }
  return DEFAULT_THEME;
}

export function applyTheme(id: ThemeId): void {
  document.documentElement.setAttribute("data-theme", id);
}

export function setTheme(id: ThemeId): void {
  applyTheme(id);
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch {
    // best-effort persistence only
  }
}
