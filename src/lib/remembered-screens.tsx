"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useSyncExternalStore, type ReactNode } from "react";

/**
 * Each main screen remembers what it last showed (its props from the server), on this phone, so
 * the next time it is opened it is drawn at once from that, and the fresh one replaces it a moment
 * later, quietly, instead of a loading shape first. As a phone app opens on what it last showed.
 * - Only a screen's plain view (no "?" in its address: this month, the usual range) is kept and
 *   used, so another month never shows the wrong figures first.
 * - Kept per account (`walletbot:me`) and wiped on logout and on the login page (forgetScreens).
 * - In memory too, so within a visit it is there without reading storage.
 */
const PREFIX = "walletbot:screen:";
/** Past this a screen isn't kept on disk (storage is small); in memory it still is. */
const MAX_CHARS = 400_000;
const memory = new Map<string, unknown>();

function account(): string | null {
  try {
    return localStorage.getItem("walletbot:me");
  } catch {
    return null;
  }
}

function remember(screen: string, props: unknown) {
  memory.set(screen, props);
  try {
    const owner = account();
    if (!owner) return;
    const raw = JSON.stringify({ owner, props });
    if (raw.length > MAX_CHARS) localStorage.removeItem(PREFIX + screen);
    else localStorage.setItem(PREFIX + screen, raw);
  } catch {
    // Storage full or blocked: memory only.
  }
}

function recall(screen: string): unknown {
  if (memory.has(screen)) return memory.get(screen);
  try {
    const raw = localStorage.getItem(PREFIX + screen);
    if (!raw) return null;
    const kept = JSON.parse(raw) as { owner?: string; props?: unknown };
    if (!kept?.props || kept.owner !== account()) return null;
    memory.set(screen, kept.props);
    return kept.props;
  } catch {
    return null;
  }
}

/**
 * The screens handed over after login (components/WarmScreens): kept as if they had been shown,
 * those not kept yet only, and only for the account this phone is signed in to.
 */
export function rememberHanded(owner: string, screens: Record<string, unknown>) {
  if (owner !== account()) return;
  for (const [screen, props] of Object.entries(screens)) if (!recall(screen)) remember(screen, props);
}

/** Of these screens, the ones this phone hasn't kept. */
export function notKept(screens: readonly string[]): string[] {
  return screens.filter((s) => !recall(s));
}

/** On logout and on the login page: nothing of the account's screens stays on the phone. */
export function forgetScreens() {
  memory.clear();
  try {
    // So the next login is handed them again (components/WarmScreens).
    sessionStorage.removeItem("walletbot:warmed");
    // The income tax screen's figures (income not written in the app, tax paid): the account's own.
    localStorage.removeItem("walletbot:tax");
    localStorage.removeItem("walletbot:fx-rates");
    // Bills put away as not repeating: their keys hold the notes written (lib/repeats).
    localStorage.removeItem("walletbot:repeats-hidden");
    // The electricity screen's load, rent and rates (/power).
    localStorage.removeItem("walletbot:power");
    // The trip that is on (lib/running-trip): another account's would mark this one's expenses.
    localStorage.removeItem("walletbot:trip");
    // The shops' names offered in the add-entry sheet (lib/recent-shops).
    localStorage.removeItem("walletbot:shops");
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // Storage blocked: nothing was kept.
  }
}

/** Called by a screen with the props it was given: kept when it is the screen's plain view. */
export function useRememberScreen(screen: string, props: object) {
  const plain = useSearchParams().size === 0;
  useEffect(() => {
    if (!plain) return;
    // After the screen is drawn, so keeping it never slows that.
    const id = setTimeout(() => remember(screen, props), 300);
    return () => clearTimeout(id);
  }, [screen, props, plain]);
}

const nothing = () => () => {};

/**
 * In place of a screen's loading shape: the screen as it was last shown, when it was kept, else
 * the loading shape (`fallback`). `view` draws the screen from the kept props.
 */
export function Recall<P>({ screen, fallback, view }: { screen: string; fallback: ReactNode; view: (props: P) => ReactNode }) {
  return (
    <Suspense fallback={fallback}>
      <Recalled screen={screen} fallback={fallback} view={view} />
    </Suspense>
  );
}

function Recalled<P>({ screen, fallback, view }: { screen: string; fallback: ReactNode; view: (props: P) => ReactNode }) {
  const plain = useSearchParams().size === 0;
  // Read on the phone only: the server (and the first paint of a fresh load) shows the shape.
  const kept = useSyncExternalStore(nothing, () => (plain ? recall(screen) : null), () => null);
  return kept ? view(kept as P) : fallback;
}
