/**
 * How the bottom bar looks and which buttons it holds (3 to 7), chosen on the account page.
 * Kept in this browser only, like the theme: each phone can have its own bar.
 *
 * Button ids are stored, so never change one; add new ones instead (labels and icons are in
 * components/nav-widgets.tsx, which must have an entry for every id here).
 */
export const NAV_WIDGETS = [
  "home", "dashboard", "budget", "account", "chat", "voice", "add-expense", "add-income",
  "balance", "dues", "calendar", "year", "goals", "search", "notes", "emi", "split",
  "recurring", "categories", "events", "zakat",
] as const;
export type NavWidget = (typeof NAV_WIDGETS)[number];
const known = (id: unknown): id is NavWidget => NAV_WIDGETS.includes(id as NavWidget);

export const NAV_STYLES = ["classic", "floating", "minimal", "tabs", "dock"] as const;
export type NavStyle = (typeof NAV_STYLES)[number];

/** The buttons, left to right. */
export type NavSlots = NavWidget[];

export const NAV_MIN = 3;
export const NAV_MAX = 7;

/**
 * Where the big middle button is, or -1: only an odd number of buttons has a middle.
 * With an even number, every button is the same size.
 */
export const bigSlot = (count: number) => (count % 2 ? (count - 1) / 2 : -1);

export interface NavLayout {
  style: NavStyle;
  slots: NavSlots;
  /** Names under the icons; off shows icons only (screen readers still hear the names). */
  labels: boolean;
}

export const DEFAULT_NAV: NavLayout = {
  style: "classic",
  slots: ["home", "dashboard", "chat", "budget", "account"],
  labels: true,
};

const KEY = "walletbot:nav";

// useSyncExternalStore needs the same object back while nothing changed.
let cachedRaw: string | null | undefined;
let cached: NavLayout = DEFAULT_NAV;
// Used when this browser blocks storage: the choice lasts until the page reloads.
let memory: NavLayout | null = null;

function parse(raw: string | null): NavLayout {
  if (!raw) return DEFAULT_NAV;
  try {
    return parseNavLayout(JSON.parse(raw)) ?? DEFAULT_NAV;
  } catch {
    return DEFAULT_NAV;
  }
}

/**
 * A saved bar, checked: from this phone's storage or from the server, so anything may be in it.
 * A button that no longer exists (or a broken save) falls back to the usual one in that place,
 * and the same button is never shown twice. Null when it isn't a bar at all.
 */
export function parseNavLayout(value: unknown): NavLayout | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<Record<keyof NavLayout, unknown>>;
  const style = NAV_STYLES.includes(v.style as NavStyle) ? (v.style as NavStyle) : DEFAULT_NAV.style;
  const slots: unknown[] = Array.isArray(v.slots) ? v.slots : [];
  const count = slots.length >= NAV_MIN && slots.length <= NAV_MAX ? slots.length : DEFAULT_NAV.slots.length;
  const used = new Set<string>();
  const out: (NavWidget | "")[] = Array.from({ length: count }, (_, i) => {
    const id: unknown = slots[i];
    if (known(id) && !used.has(id)) {
      used.add(id);
      return id;
    }
    return "";
  });
  const spare = spareWidgets(out);
  // Bars saved before names could be hidden show them.
  const labels = v.labels !== false;
  return { style, slots: out.map((id) => id || spare.shift()!), labels };
}

/** Buttons not on the bar yet, the most useful first: to fill a gap or a newly added place. */
export function spareWidgets(onBar: readonly string[]): NavWidget[] {
  return [...DEFAULT_NAV.slots, ...SPARES, ...NAV_WIDGETS].filter((id, i, all) => !onBar.includes(id) && all.indexOf(id) === i);
}

/**
 * The bar with `count` buttons. The big middle button stays in the middle; the others keep
 * their order around it. A new place gets a useful button not on the bar yet; one fewer drops
 * the last button on the right.
 */
export function resizeNav(slots: readonly NavWidget[], count: number): NavSlots {
  const n = Math.min(NAV_MAX, Math.max(NAV_MIN, count));
  // Even bars have no big button: the one just right of the middle takes its place.
  const centre = slots[Math.floor(slots.length / 2)];
  const others = slots.filter((id) => id !== centre);
  const spare = spareWidgets(slots);
  while (others.length < n - 1) others.push(spare.shift()!);
  const kept = others.slice(0, n - 1);
  const at = Math.floor(n / 2);
  return [...kept.slice(0, at), centre, ...kept.slice(at)];
}

export const isDefaultNav = (l: NavLayout) =>
  l.style === DEFAULT_NAV.style && l.labels === DEFAULT_NAV.labels && l.slots.join() === DEFAULT_NAV.slots.join();

/** Good buttons to offer next, after the usual five. */
const SPARES: NavWidget[] = ["balance", "dues", "search", "goals", "calendar"];

export function getNavLayout(): NavLayout {
  if (memory) return memory;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // Storage blocked: the usual bar.
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parse(raw);
  }
  return cached;
}

export const getServerNavLayout = () => DEFAULT_NAV;

const listeners = new Set<() => void>();

/** For useSyncExternalStore: told when the bar changes here or in another tab. */
export function subscribeNavLayout(onChange: () => void) {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function setNavLayout(next: NavLayout | null) {
  try {
    if (!next || isDefaultNav(next)) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    memory = next;
  }
  listeners.forEach((l) => l());
}
