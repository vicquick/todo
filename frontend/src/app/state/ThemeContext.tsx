import { createContext, useContext, useEffect, useState } from "react";

/**
 * Theme state — two orthogonal axes:
 *  - mode (light/dark): per-session override on top of the system preference
 *    (sessionStorage, so each fresh browser session follows the system again).
 *  - palette (gruvbox/minimal): a persistent colour-palette choice
 *    (localStorage). Applied as `data-palette` on <html>; "gruvbox" is the
 *    default and sets no attribute.
 *
 * Both are also applied pre-paint by the inline script in index.html to avoid
 * any flash; this provider just keeps them in sync at runtime.
 */
const THEME_KEY = "cairn.theme";
const PALETTE_KEY = "cairn.palette";

export type Palette = "gruvbox" | "minimal";

type Ctx = {
  dark: boolean;
  toggle: () => void;
  palette: Palette;
  setPalette: (p: Palette) => void;
};

const ThemeCtx = createContext<Ctx>({
  dark: false,
  toggle: () => {},
  palette: "gruvbox",
  setPalette: () => {},
});

const bgFor = (dark: boolean, palette: Palette) =>
  palette === "minimal" ? (dark ? "#0a0a0a" : "#ffffff") : dark ? "#282828" : "#fbf1c7";

function applyMetaThemeColor(dark: boolean, palette: Palette) {
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute("content", bgFor(dark, palette));
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState<boolean>(() => {
    try {
      const stored = sessionStorage.getItem(THEME_KEY);
      if (stored === "dark" || stored === "light") return stored === "dark";
    } catch {}
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  });

  const [palette, setPaletteState] = useState<Palette>(() => {
    try {
      return localStorage.getItem(PALETTE_KEY) === "minimal" ? "minimal" : "gruvbox";
    } catch {
      return "gruvbox";
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try {
      sessionStorage.setItem(THEME_KEY, dark ? "dark" : "light");
    } catch {}
    applyMetaThemeColor(dark, palette);
  }, [dark, palette]);

  useEffect(() => {
    const r = document.documentElement;
    if (palette === "gruvbox") r.removeAttribute("data-palette");
    else r.setAttribute("data-palette", palette);
    try {
      localStorage.setItem(PALETTE_KEY, palette);
    } catch {}
    applyMetaThemeColor(dark, palette);
  }, [palette, dark]);

  return (
    <ThemeCtx.Provider
      value={{
        dark,
        toggle: () => setDark((d) => !d),
        palette,
        setPalette: setPaletteState,
      }}
    >
      {children}
    </ThemeCtx.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeCtx);
}
