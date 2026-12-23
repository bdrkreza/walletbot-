/**
 * How far down each screen was (components/ScrollMemory), kept across the reload that puts a new
 * version in (lib/new-version), so the new app opens each screen where it was left.
 */
/** How far down each screen was, by its address, while the app stays open. */
export const spots = new Map<string, number>();
/** Where they are kept across the reload that puts a new version in (components/SilentUpdate). */
const RELOAD_KEY = "walletbot:scroll";

// Back from that reload: each screen where it was, then forgotten (a reload by hand starts at the top).
if (typeof window !== "undefined") {
  try {
    const kept = sessionStorage.getItem(RELOAD_KEY);
    sessionStorage.removeItem(RELOAD_KEY);
    if (kept) for (const [path, top] of Object.entries(JSON.parse(kept) as Record<string, number>)) if (typeof top === "number") spots.set(path, top);
  } catch {
    // Nothing kept: screens start at the top.
  }
}

/** Before the app reloads itself for a new version: every screen's place, the one on screen's included. */
export function keepScrollForReload() {
  const main = document.querySelector<HTMLElement>("main[data-pull]");
  if (main) spots.set(location.pathname, main.scrollTop);
  try {
    sessionStorage.setItem(RELOAD_KEY, JSON.stringify(Object.fromEntries(spots)));
  } catch {
    // Storage blocked: the screens start at the top.
  }
}
