/**
 * Whether now is a bad moment to put the new version in (components/SilentUpdate): the app
 * reloads itself only when nothing would be lost or cut short by it.
 * - a sheet, a dialog or a menu is open (something is being written or chosen);
 * - a field has the focus (something is being typed);
 * - a screen holds it (`useHoldUpdate`): the chat or the voice screen waiting for the AI;
 * - a change is being saved behind the screen (a live item, lib/offline-queue): it would be sent
 *   again after, safely, but the moment after it is saved is as good. (One waiting for a
 *   connection doesn't hold it: that may be a long wait, and the list survives the reload.)
 */
import { useEffect } from "react";
import { readQueue } from "./offline-queue";

let holds = 0;

/** While `on`, the app is not reloaded for an update. */
export function useHoldUpdate(on: boolean) {
  useEffect(() => {
    if (!on) return;
    holds += 1;
    return () => {
      holds -= 1;
    };
  }, [on]);
}

export function updateHeld(): boolean {
  if (holds > 0) return true;
  if (document.querySelector('[role="dialog"], [aria-modal="true"], [role="menu"]')) return true;
  const el = document.activeElement as HTMLElement | null;
  if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return true;
  try {
    if (navigator.onLine && readQueue().some((i) => i.live)) return true;
  } catch {
    // The list can't be read: nothing to wait for.
  }
  return false;
}
