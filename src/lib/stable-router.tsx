"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";

type Router = ReturnType<typeof useRouter>;

const RouterContext = createContext<Router | null>(null);

/**
 * Next's `useRouter()` reads the screen's place in the route tree too, which is new on every move
 * to another screen: so a screen that called it was drawn again on every move, even kept hidden
 * behind the one on top (the calendar, the year, search and the dashboard, some 10 to 30 ms each
 * on a phone, every time). This hands the screens one router for good instead, which calls the
 * latest one; only this small piece, at the shell, follows the moves.
 */
export function StableRouter({ children }: { children: ReactNode }) {
  const router = useRouter();
  const latest = useRef(router);
  useLayoutEffect(() => {
    latest.current = router;
  }, [router]);
  const stable = useMemo<Router>(
    () => ({
      back: () => latest.current.back(),
      forward: () => latest.current.forward(),
      refresh: () => latest.current.refresh(),
      push: (href, options) => latest.current.push(href, options),
      replace: (href, options) => latest.current.replace(href, options),
      prefetch: (href, options) => latest.current.prefetch(href, options),
      // Only for keys tied to a screen kept hidden; nothing here uses it.
      bfcacheId: "_b_0_",
    }),
    [],
  );
  return <RouterContext value={stable}>{children}</RouterContext>;
}

/** The router, for anything inside a screen: unlike `useRouter()`, it never draws it again. */
export function useStableRouter(): Router {
  const router = use(RouterContext);
  if (!router) throw new Error("useStableRouter outside StableRouter");
  return router;
}
