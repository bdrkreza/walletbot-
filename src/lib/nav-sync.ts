import { saveNavLayout } from "@/app/[lang]/(app)/nav-actions";
import { getNavLayout, isDefaultNav, setNavLayout, type NavLayout } from "./nav-layout";

/**
 * Keeps the bottom bar the same on every phone the user signs in on. This phone's copy (in
 * nav-layout.ts) is what the bar draws from, so it shows at once and works offline; the account
 * holds the newest choice, with the time it was saved.
 */
const PENDING = "walletbot:nav-pending"; // "1": a change made here hasn't reached the server yet
const SEEN = "walletbot:nav-seen"; // the save time of the newest bar this phone has

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the bar still changes for this visit.
  }
};

let timer: ReturnType<typeof setTimeout> | undefined;
let edits = 0;

/** A change made on the account page: shown at once, sent a moment after the last tap. */
export function changeNav(next: NavLayout | null) {
  setNavLayout(next);
  edits++;
  write(PENDING, "1");
  clearTimeout(timer);
  timer = setTimeout(() => void push(), 700);
}

async function push() {
  const sentAt = edits;
  let at: number | null = null;
  try {
    at = await saveNavLayout(getNavLayout());
  } catch {
    // Offline: still waiting, sent on the next load.
  }
  if (at === null) return;
  // Only done if nothing was changed while it was on its way; otherwise the next send follows.
  if (edits === sentAt) write(PENDING, null);
  if (at > 0) write(SEEN, String(at));
}

/** The account's bar, given on each load of the app. */
export function takeServerNav(layout: NavLayout | null, at: number) {
  if (read(PENDING)) {
    void push();
    return;
  }
  const seen = Number(read(SEEN)) || 0;
  if (at > seen) {
    // Chosen on another phone since this one last looked.
    write(SEEN, String(at));
    setNavLayout(layout);
  } else if (at === 0 && seen === 0 && !isDefaultNav(getNavLayout())) {
    // Arranged on this phone before the account could keep it: the account learns it now.
    void push();
  }
}
