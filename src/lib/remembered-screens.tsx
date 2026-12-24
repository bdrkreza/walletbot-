"use client";

import { useSearchParams } from "next/navigation";
import { use, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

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
/** Figures as text, worked out once per object: to keep on disk, and to see whether fresh ones say anything new. */
const asText = new WeakMap<object, string>();
function textOf(props: unknown): string {
  if (!props || typeof props !== "object") return JSON.stringify(props) ?? "";
  let text = asText.get(props);
  if (text === undefined) {
    text = JSON.stringify(props);
    asText.set(props, text);
  }
  return text;
}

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
    const raw = `{"owner":${JSON.stringify(owner)},"props":${textOf(props)}}`;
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

const nothing = () => () => {};

/** A promise from the server (React's own): its status says whether the figures are in already. */
type Delivered<P> = Promise<P> & { status?: string };
/** Statuses of React's server promises that are not in yet: anything else reads without waiting. */
const WAITING = new Set(["pending", "blocked", "halted"]);

/**
 * A main screen drawn from its figures as the server sends them (`data`, not awaited): while they
 * are on the way, from what was kept last time, and then the fresh ones in the same place. In the
 * same place matters: drawn in the loading shape's stead, as it was before, the kept screen was thrown away
 * and the whole screen built again when the fresh one came, some 900 things twice on every tab
 * switch; here React changes only what differs. Nothing kept: it waits as before, the page's
 * Suspense showing the loading shape. `view` must be one function for good (not made in render),
 * so a screen kept alive but hidden is not drawn again when the address changes.
 */
export function KeptScreen<P extends object>({ screen, data, view }: { screen: string; data: Promise<P>; view: (props: P, kept: boolean) => ReactNode }) {
  const plain = useSearchParams().size === 0;
  const kept = useSyncExternalStore(nothing, () => (plain ? (recall(screen) as P | null) : null), () => null);
  // The figures last shown, and the promise they came from.
  const [shown, setShown] = useState<{ data: Promise<P>; props?: P; failed?: boolean } | null>(null);
  const status = (data as Delivered<P>).status;
  const ready = typeof status === "string" && !WAITING.has(status);
  useEffect(() => {
    if (ready) return;
    let live = true;
    data.then(
      (props) => live && setShown({ data, props }),
      // Read again below, so the error screen shows as it would have.
      () => live && setShown({ data, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [data, ready]);

  let props: P;
  let fromKept = false;
  if (shown?.data === data && shown.props) props = shown.props;
  else if (ready || (shown?.data === data && shown.failed) || (!shown?.props && !kept)) props = use(data);
  else if (shown?.props) props = shown.props;
  else {
    props = kept!;
    fromKept = true;
  }
  // Figures that say just what the ones drawn last did (the usual case: nothing changed since
  // the screen was last seen) go on with those, so the screen isn't drawn again for nothing (10
  // to 50 ms a screen on a phone, every time it was opened).
  const [before, setBefore] = useState<P | null>(null);
  const same = !!before && before !== props && textOf(before) === textOf(props);
  const drawn = same ? before! : props;
  if (drawn !== before) setBefore(drawn);

  useEffect(() => {
    if (fromKept || !plain) return;
    // After the screen is drawn, so keeping it never slows that; not at all when it says what is
    // kept already.
    const id = setTimeout(() => {
      if (!kept || textOf(kept) !== textOf(props)) remember(screen, props);
    }, 300);
    return () => clearTimeout(id);
  }, [screen, props, fromKept, plain, kept]);

  // A view that doesn't ask whether it is the kept one isn't drawn again when the fresh one comes
  // and says the same.
  const asked = view.length > 1 && fromKept;
  return useMemo(() => view(drawn, asked), [view, drawn, asked]);
}
