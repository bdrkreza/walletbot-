"use client";

import { useEffect, useEffectEvent, useState } from "react";

/** The browser's CloseWatcher (Chrome and Edge 120+, Samsung Internet); not yet in TypeScript's DOM types. */
type CloseWatcherLike = { onclose: (() => void) | null; destroy(): void };
type CloseWatcherCtor = new () => CloseWatcherLike;

/**
 * Android's back button (or back swipe) closes what is open on top, the way native apps do,
 * instead of leaving the screen or the app behind it. Also Esc on a computer.
 *
 * Uses the browser's CloseWatcher, made for exactly this, rather than extra history entries:
 * those would get in the way of Next's own navigation and of addresses that change while a
 * sheet is open (the search filters). Each open dialog holds one; the newest closes first, so a
 * sheet opened from another sheet closes before it. Where there is no CloseWatcher (Safari,
 * which has no back button on iPhone anyway), nothing changes.
 *
 * A close that is refused (a note that could not be saved stays open) arms it again, so the next
 * press still closes rather than going back a screen. Components that also close on Esc in
 * their own onKeyDown should call preventDefault there, so one key press does not close twice.
 */
export function useBackClose(onClose: () => void, active = true) {
  const close = useEffectEvent(onClose);
  // Bumped after each back press: a dialog still open then gets a new watcher.
  const [armed, setArmed] = useState(0);

  useEffect(() => {
    if (!active) return;
    const Watcher = (window as unknown as { CloseWatcher?: CloseWatcherCtor }).CloseWatcher;
    if (!Watcher) return;
    let watcher: CloseWatcherLike;
    try {
      watcher = new Watcher();
    } catch {
      return;
    }
    watcher.onclose = () => {
      close();
      setArmed((n) => n + 1);
    };
    return () => watcher.destroy();
  }, [active, armed]);
}
