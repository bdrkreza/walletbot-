"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { haptic } from "@/lib/haptic";
import { bigSlot, getNavLayout, getServerNavLayout, subscribeNavLayout, type NavLayout } from "@/lib/nav-layout";
import { useAppUI } from "./AppUI";
import { useT } from "./LangProvider";
import { activeSlot, navWidgets, type NavWidgetInfo } from "./nav-widgets";
import { SAVED_EVENT } from "@/lib/saved-event";

/** The Navigation API's history list (Chrome), for the one question below. */
type NavHistory = { canGoBack: boolean; currentEntry: { index: number } | null; entries: () => { url: string | null }[] };

/** Whether the step back in this tab's history is plain Home (not Home with a sheet asked open). */
function backIsHome() {
  const nav = (window as Window & { navigation?: NavHistory }).navigation;
  if (!nav?.canGoBack || !nav.currentEntry) return false;
  const url = nav.entries()[nav.currentEntry.index - 1]?.url;
  if (!url) return false;
  const prev = new URL(url);
  return prev.origin === location.origin && !prev.search && /^\/((bn|en)\/?)?$/.test(prev.pathname);
}

/** Back to the top of the screen, as tapping the tab you are on does in Android apps. */
function toTop() {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.querySelector<HTMLElement>("main[data-pull]")?.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
}

/** The bar at the bottom of every screen, in the design and with the buttons chosen on the account page. */
export default function BottomNav() {
  // The server can't know this phone's choice: it draws the usual bar, and the chosen one follows.
  const layout = useSyncExternalStore(subscribeNavLayout, getNavLayout, getServerNavLayout);
  const t = useT();
  const all = navWidgets(t);
  const hrefs = layout.slots.map((id) => all[id]?.href).filter((h): h is string => !!h);
  useTabsReady(hrefs.join(" "));
  return <NavBar layout={layout} />;
}

/** How often the tabs' frames are looked at while the app is on screen. */
const TABS_EVERY = 60_000;

/**
 * Keeps every tab's frame on the phone, so a tap on the bar switches at once, without waiting for
 * the server (far away, in Sydney). Next drops the frames it fetched ahead after every save (the
 * Server Actions' revalidatePath) and after a few minutes, and a tab tapped then waited for the
 * network with the old screen up. Asked again after a save, on every move, when the app comes
 * back into view or online, and every minute: a frame still kept costs nothing (router.prefetch
 * asks only for what is missing).
 */
function useTabsReady(list: string) {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const hrefs = ["/", ...list.split(" ").filter(Boolean)];
    const warm = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      for (const href of new Set(hrefs)) router.prefetch(href);
    };
    // After a save, once its answer (and with it the dropped frames) is in.
    let soon = 0;
    const afterSave = () => {
      window.clearTimeout(soon);
      soon = window.setTimeout(warm, 400);
    };
    const onShow = () => document.visibilityState === "visible" && warm();
    const timer = window.setInterval(warm, TABS_EVERY);
    const first = window.setTimeout(warm, 400);
    window.addEventListener(SAVED_EVENT, afterSave);
    window.addEventListener("online", warm);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(first);
      window.clearTimeout(soon);
      window.removeEventListener(SAVED_EVENT, afterSave);
      window.removeEventListener("online", warm);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [router, list, pathname]);
}

/**
 * One bar in any of the five designs. With `preview`, a picture of it for the account page:
 * nothing in it can be tapped or focused, and screen readers skip it.
 */
export function NavBar({ layout, preview = false }: { layout: NavLayout; preview?: boolean }) {
  const t = useT();
  const { openEntry } = useAppUI();
  const pathname = usePathname();
  const all = navWidgets(t);
  const items = layout.slots.map((id) => all[id]);
  // A preview lights the first button, so each design shows what "you are here" looks like.
  const lit = preview ? 0 : activeSlot(layout.slots, all, pathname);

  /** The button itself: a link to its screen, or the add button that opens the entry form. */
  const item = (i: number, className: string, children: ReactNode, labelShown: boolean) => {
    const w = items[i];
    const label = w.aria ?? (labelShown ? undefined : w.label);
    if (preview) {
      return (
        <span key={i} className={className}>
          {children}
        </span>
      );
    }
    if (w.add) {
      return (
        <button
          key={i}
          type="button"
          onClick={() => {
            haptic("tap");
            openEntry(w.add);
          }}
          aria-label={label}
          className={className}
        >
          {children}
        </button>
      );
    }
    return (
      <Link
        key={i}
        href={w.href!}
        // As in Android apps, back from any tab goes to Home, and back from Home leaves the app:
        // moving between tabs takes the place of the screen before instead of adding to the
        // history. Only Home's own buttons add a step, so back returns to it.
        replace={pathname !== "/"}
        aria-label={label}
        aria-current={lit === i ? "page" : undefined}
        onClick={(e) => {
          // A new tab or window (Ctrl, Shift, middle click): the browser's own business.
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
          // The screen already open: back to its top instead of loading it again.
          if (pathname === w.href) {
            e.preventDefault();
            toTop();
            return;
          }
          // A light tick when moving to another screen.
          haptic("tap");
          // Home when Home is the step before: go back to it, so the next back leaves the app
          // instead of finding Home there a second time.
          if (w.href === "/" && backIsHome()) {
            e.preventDefault();
            history.back();
          }
        }}
        className={className}
      >
        {children}
        <NavPending />
      </Link>
    );
  };

  const style = layout.style;
  // 6 or 7 buttons: a little narrower, so every name still fits on a phone.
  const ctx: Bar = {
    items,
    lit,
    item,
    mid: bigSlot(items.length),
    dense: items.length > 5,
    // Names hidden: still there for screen readers, just not drawn.
    hide: layout.labels ? "" : "sr-only ",
  };
  const bar =
    style === "floating"
      ? floating(ctx)
      : style === "minimal"
        ? minimal(ctx)
        : style === "tabs"
          ? tabs(ctx)
          : style === "dock"
            ? dock(ctx)
            : classic(ctx);

  // Clear of the phone's gesture bar or buttons when the page is drawn under them (edge to
  // edge), and the usual gap when it isn't. Not in a preview, which sits inside a page.
  const pb = preview ? "pb-2.5" : "pb-[max(0.625rem,env(safe-area-inset-bottom))]";
  const outer =
    style === "floating" || style === "dock"
      ? // Floats above the screen's background, with a gap below.
        `px-3 ${pb} pt-1 sm:pb-3`
      : `border-t border-slate-900/6 bg-white/88 px-2 ${pb} pt-1.5 shadow-[0_-4px_20px_rgba(15,23,42,0.04)] backdrop-blur-lg backdrop-saturate-[1.4] sm:pb-3`;

  if (preview) {
    return (
      <div aria-hidden inert className={`pointer-events-none select-none ${outer}`}>
        {bar}
      </div>
    );
  }
  return (
    <nav
      data-main-nav
      aria-label={t("প্রধান নেভিগেশন", "Main navigation")}
      // Holds still above the screens fading under it (page transitions, globals.css). Only here:
      // two elements with one name would stop every transition.
      style={{ viewTransitionName: "app-nav" }}
      className={`relative z-45 shrink-0 touch-none ${outer}`}>
      {bar}
    </nav>
  );
}

/**
 * Marks the tapped button while its screen is on the way (globals.css lights it and makes it
 * breathe): on a slow network, a screen not fetched ahead could keep the old one up a moment,
 * and without this the tap looked as if it had done nothing.
 */
function NavPending() {
  const { pending } = useLinkStatus();
  return pending ? <span data-nav-pending hidden /> : null;
}

type Item = (i: number, className: string, children: ReactNode, labelShown: boolean) => ReactNode;
interface Bar {
  items: NavWidgetInfo[];
  /** The lit button, or -1. */
  lit: number;
  item: Item;
  /** The big middle button, or -1 when the bar has an even number of buttons. */
  mid: number;
  dense: boolean;
  /** "sr-only " when names are hidden, put before a name's classes. */
  hide: string;
}
const sr = (w: NavWidgetInfo) => <span className="sr-only">{w.label}</span>;
/** As many equal columns as buttons. */
const cols = (n: number) => ({ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` });

/** The original: labels under icons, the middle button raised in a green circle. */
function classic({ items, lit, item, mid, dense, hide }: Bar) {
  const side = (i: number) => {
    const w = items[i];
    const on = lit === i;
    const Icon = w.icon;
    return item(
      i,
      "group flex min-w-0 flex-col items-center justify-center gap-0.5 py-1",
      <>
        <span
          // The pill behind the lit icon opens out from its middle (globals.css, .nav-pill).
          data-on={on || undefined}
          className={`nav-pill flex h-8 w-full max-w-14 items-center justify-center rounded-full transition-colors ${
            on ? "text-emerald-700" : "text-slate-400 group-hover:text-slate-700"
          }`}
        >
          <Icon className="h-5 w-5" strokeWidth={on ? 2.4 : 2} />
        </span>
        <span className={`${hide}max-w-full truncate ${dense ? "text-[10px]" : "text-[11px]"} ${on ? "font-bold text-emerald-700" : "font-semibold text-slate-500"}`}>{w.label}</span>
      </>,
      true,
    );
  };
  const centre = (i: number) => {
    const c = items[i];
    const on = lit === i;
    const Icon = c.icon;
    return item(
        i,
        "-mt-8 flex min-w-0 flex-col items-center justify-center gap-1",
        <>
          <span
            className={`flex h-15 w-15 items-center justify-center rounded-full text-white shadow-lg ring-4 ring-white transition active:scale-95 ${
              on
                ? "bg-emerald-800 shadow-emerald-900/30"
                : "bg-linear-to-br from-emerald-500 to-teal-700 shadow-emerald-600/35 hover:from-emerald-600 hover:to-teal-800"
            }`}
          >
            <Icon className="h-7 w-7" strokeWidth={2.2} />
          </span>
          <span className={`${hide}max-w-full truncate ${dense ? "text-[10px]" : "text-[11px]"} font-bold ${on ? "text-emerald-800" : "text-emerald-700"}`}>{c.label}</span>
        </>,
        true,
      );
  };
  return (
    <div className="grid items-end" style={cols(items.length)}>
      {items.map((_, i) => (i === mid ? centre(i) : side(i)))}
    </div>
  );
}

/** A rounded pill floating above the screen; the lit button opens out to show its name. */
function floating({ items, lit, item, mid, dense, hide }: Bar) {
  return (
    <div className="flex items-center justify-between rounded-full border border-slate-900/6 bg-white/88 p-1.5 shadow-[0_8px_24px_rgba(15,23,42,0.12)] backdrop-blur-lg">
      {items.map((w, i) => {
        const on = lit === i;
        const Icon = w.icon;
        if (i === mid) {
          return item(
            i,
            `flex h-11 ${dense ? "w-10" : "w-11"} shrink-0 items-center justify-center rounded-full text-white shadow-md transition active:scale-95 ${
              on ? "bg-emerald-800" : "bg-linear-to-br from-emerald-500 to-teal-700"
            }`,
            <>
              <Icon className="h-5 w-5" strokeWidth={2.2} />
              {sr(w)}
            </>,
            false,
          );
        }
        const open = on && !dense && !hide;
        return item(
          i,
          open
            ? "flex h-11 min-w-0 items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-white transition"
            : `flex h-11 ${dense ? "w-10" : "w-11"} shrink-0 items-center justify-center rounded-full transition ${
                on ? "bg-emerald-600 text-white" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              }`,
          <>
            <Icon className="h-5 w-5 shrink-0" strokeWidth={on ? 2.4 : 2} />
            {open ? <span className="truncate text-xs font-bold">{w.label}</span> : sr(w)}
          </>,
          open,
        );
      })}
    </div>
  );
}

/** Icons only and a small dot under the lit one; the middle button a green square. */
function minimal({ items, lit, item, mid }: Bar) {
  return (
    <div className="grid items-center py-0.5" style={cols(items.length)}>
      {items.map((w, i) => {
        const on = lit === i;
        const Icon = w.icon;
        if (i === mid) {
          return item(
            i,
            "flex min-w-0 justify-center",
            <>
              <span
                className={`flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-md transition active:scale-95 ${
                  on ? "bg-emerald-800" : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={2.2} />
              </span>
              {sr(w)}
            </>,
            false,
          );
        }
        return item(
          i,
          `group flex h-11 min-w-0 flex-col items-center justify-center gap-1 ${on ? "text-emerald-700" : "text-slate-400 hover:text-slate-700"}`,
          <>
            <Icon className="h-5.5 w-5.5" strokeWidth={on ? 2.4 : 2} />
            <span className={`h-1 w-1 rounded-full ${on ? "bg-emerald-600" : "bg-transparent"}`} />
            {sr(w)}
          </>,
          false,
        );
      })}
    </div>
  );
}

/** Flat tabs, all the same size, with a line above the lit one. */
function tabs({ items, lit, item, mid, dense, hide }: Bar) {
  return (
    <div className="-mt-1.5 grid" style={cols(items.length)}>
      {items.map((w, i) => {
        const on = lit === i;
        const Icon = w.icon;
        const middle = i === mid;
        return item(
          i,
          "relative flex min-w-0 flex-col items-center justify-center gap-0.5 pb-0.5 pt-2.5",
          <>
            <span className={`absolute left-1/2 top-0 h-0.75 w-9 -translate-x-1/2 rounded-b-full ${on ? "bg-emerald-600" : "bg-transparent"}`} />
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                middle ? "bg-emerald-600 text-white" : on ? "text-emerald-700" : "text-slate-400"
              }`}
            >
              <Icon className={middle ? "h-4.5 w-4.5" : "h-5 w-5"} strokeWidth={on ? 2.4 : 2} />
            </span>
            <span className={`${hide}max-w-full truncate ${dense ? "text-[10px]" : "text-[11px]"} ${on ? "font-bold text-emerald-700" : "font-semibold text-slate-500"}`}>{w.label}</span>
          </>,
          true,
        );
      })}
    </div>
  );
}

/** A dark dock floating above the screen, the middle button rising out of it. */
function dock({ items, lit, item, mid, hide }: Bar) {
  return (
    <div style={cols(items.length)} className="grid items-end rounded-[1.75rem] bg-slate-900 px-1 pb-1.5 pt-1.5 shadow-xl shadow-slate-900/25">
      {items.map((w, i) => {
        const on = lit === i;
        const Icon = w.icon;
        if (i === mid) {
          return item(
            i,
            "-mt-7 flex min-w-0 flex-col items-center gap-0.5",
            <>
              <span
                className={`flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg ring-4 ring-shell transition active:scale-95 ${
                  on ? "bg-emerald-700" : "bg-linear-to-br from-emerald-400 to-teal-600"
                }`}
              >
                <Icon className="h-6 w-6" strokeWidth={2.2} />
              </span>
              <span className={`${hide}max-w-full truncate text-[10px] font-bold text-emerald-300`}>{w.label}</span>
            </>,
            true,
          );
        }
        return item(
          i,
          `flex min-w-0 flex-col items-center gap-0.5 ${on ? "text-white" : "text-white/55 hover:text-white/85"}`,
          <>
            <span className={`flex h-8 w-full max-w-12 items-center justify-center rounded-full transition ${on ? "bg-white/15" : ""}`}>
              <Icon className="h-5 w-5" strokeWidth={on ? 2.4 : 2} />
            </span>
            <span className={`${hide}max-w-full truncate text-[10px] ${on ? "font-bold" : "font-semibold"}`}>{w.label}</span>
          </>,
          true,
        );
      })}
    </div>
  );
}
