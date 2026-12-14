"use client";

import { RefreshCw } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { haptic } from "@/lib/haptic";
import { useIsOffline } from "@/lib/use-offline";
import { useAppUI } from "./AppUI";
import { AI_PATHS } from "./HeaderBar";
import { useT } from "./LangProvider";

/** Below this, a touch that moves is still a tap or a scroll starting. */
const SLOP = 8;
/** How far the circle comes down at most, and where a pull counts. */
const MAX = 110;
const MARK = 72;
/** Where the circle waits while the screen loads. */
const REST = 64;
/** The circle spins at least this long, so a quick answer is still seen to have happened. */
const AT_LEAST_MS = 500;

/**
 * Pull the screen down from its top to load it again, as in Android apps: a circle comes down
 * from under the header, turning as it comes; past the mark it ticks under the finger and turns
 * green, and letting go there fetches the screen's data afresh (router.refresh, which keeps what
 * is typed and where things are) while it spins.
 *
 * Only from the very top of the screen, and only straight down: a list that is scrolled, a row
 * pushed sideways (SwipeRow), an open sheet or menu, a text box and the AI screens (which scroll
 * their own way) are left alone. Offline, it says so instead of trying.
 */
export default function PullToRefresh() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useAppUI();
  const offline = useIsOffline();
  const [loading, startLoading] = useTransition();
  const [spinning, setSpinning] = useState(false);
  const since = useRef(0);
  const circle = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLSpanElement>(null);
  const off = AI_PATHS.includes(pathname);

  const refresh = useEffectEvent(() => {
    if (offline) {
      toast(t("নেট সংযোগ নেই, এখন নতুন করে আনা যাবে না", "No connection: can't load it again right now"));
      return false;
    }
    since.current = performance.now();
    setSpinning(true);
    startLoading(() => router.refresh());
    return true;
  });
  const blocked = useEffectEvent(() => off || spinning);

  // Hides the circle once the screen has loaded and it has spun long enough.
  useEffect(() => {
    if (!spinning || loading) return;
    const timer = setTimeout(() => {
      setSpinning(false);
      const c = circle.current;
      if (!c) return;
      c.style.transition = "transform 0.25s ease-in, opacity 0.25s ease-in";
      c.style.transform = "translateY(0) scale(0.6)";
      c.style.opacity = "0";
    }, Math.max(0, AT_LEAST_MS - (performance.now() - since.current)));
    return () => clearTimeout(timer);
  }, [spinning, loading]);

  useEffect(() => {
    const main = document.querySelector<HTMLElement>("main[data-pull]");
    const c = circle.current;
    const turn = icon.current;
    if (!main || !c || !turn) return;
    c.style.top = `${main.offsetTop - 44}px`;
    let start: { x: number; y: number } | null = null;
    let pulling = false;
    let pull = 0;
    let past = false;

    /** Whether nothing between the finger and the screen is scrolled down. */
    const atTop = (target: Element) => {
      for (let el: Element | null = target; el && el !== main.parentElement; el = el.parentElement) {
        if (el.scrollTop > 0) return false;
      }
      return true;
    };

    const show = (y: number, opacity: number) => {
      c.style.transform = `translateY(${y}px)`;
      c.style.opacity = String(opacity);
    };

    const onStart = (e: TouchEvent) => {
      start = null;
      if (blocked() || e.touches.length !== 1) return;
      const target = e.target as Element;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (target.closest("[role=dialog], [role=menu], textarea, input, select, [data-no-pull]")) return;
      if (!atTop(target)) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };

    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (!pulling) {
        if (Math.abs(dx) > SLOP && Math.abs(dx) > dy) return void (start = null); // sideways
        if (dy < -SLOP) return void (start = null); // up: an ordinary scroll
        if (dy < SLOP) return;
        if (main.scrollTop > 0 || !e.cancelable) return void (start = null);
        pulling = true;
        c.style.transition = "none";
        // Top offset again: the header's height may have changed since.
        c.style.top = `${main.offsetTop - 44}px`;
      }
      e.preventDefault();
      // Follows the finger less and less, as a spring would.
      const d = dy - SLOP;
      pull = MAX * (1 - Math.exp(-d / (MAX * 1.6)));
      show(pull, Math.min(1, pull / 40));
      turn.style.transform = `rotate(${pull * 3}deg)`;
      const nowPast = pull >= MARK;
      if (nowPast !== past) {
        past = nowPast;
        c.dataset.past = nowPast ? "1" : "";
        if (nowPast) haptic("tap");
      }
    };

    const onEnd = () => {
      start = null;
      if (!pulling) return;
      pulling = false;
      const go = past;
      past = false;
      c.dataset.past = "";
      c.style.transition = "transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s";
      turn.style.transform = "";
      if (go && refresh()) show(REST, 1);
      else show(0, 0);
    };

    main.addEventListener("touchstart", onStart, { passive: true });
    main.addEventListener("touchmove", onMove, { passive: false });
    main.addEventListener("touchend", onEnd);
    main.addEventListener("touchcancel", onEnd);
    return () => {
      main.removeEventListener("touchstart", onStart);
      main.removeEventListener("touchmove", onMove);
      main.removeEventListener("touchend", onEnd);
      main.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  return (
    <div
      ref={circle}
      role="status"
      aria-live="polite"
      style={{ opacity: 0 }}
      className="pointer-events-none absolute left-1/2 z-10 -ml-5 flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-500 shadow-md ring-1 ring-slate-900/5 data-[past=1]:text-emerald-600"
    >
      <span ref={icon} className="flex">
        <RefreshCw className={`h-5 w-5 ${spinning ? "animate-spin" : ""}`} aria-hidden="true" />
      </span>
      {spinning && <span className="sr-only">{t("নতুন করে আনা হচ্ছে…", "Loading again…")}</span>}
    </div>
  );
}
