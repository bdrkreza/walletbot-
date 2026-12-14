import { BAR_SCRIPT, paintStatusBar } from "./status-bar";

/** Light, dark, or following the phone's setting. Kept in this browser only. */
export type Theme = "light" | "dark" | "system";

export const THEME_KEY = "walletbot:theme";

const isDark = (theme: string | null) =>
  theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

/**
 * Runs in <head> before the first paint, so a dark page never flashes white. It also follows the
 * phone switching between light and dark while "system" is chosen. The status bar gets the
 * colour of the screen's top edge in that theme (lib/status-bar).
 */
export const THEME_SCRIPT = `(function(){try{${BAR_SCRIPT}var k=${JSON.stringify(THEME_KEY)},d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)");function a(){var t=localStorage.getItem(k);var on=t==="dark"||(t==="system"&&m.matches);d.classList.toggle("dark",on);var c=document.querySelector('meta[name="theme-color"]');if(c)c.setAttribute("content",b(on))}a();m.addEventListener("change",a);window.addEventListener("storage",function(e){if(e.key===k)a()})}catch(e){}})()`;

export function getTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "dark" || t === "system" ? t : "light";
  } catch {
    return "light";
  }
}

const listeners = new Set<() => void>();

/** For useSyncExternalStore: told when the theme changes here or in another tab. */
export function subscribeTheme(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  const on = isDark(theme);
  document.documentElement.classList.toggle("dark", on);
  paintStatusBar();
  listeners.forEach((l) => l());
}
