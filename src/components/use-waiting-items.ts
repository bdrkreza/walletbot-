"use client";

import { createElement, useMemo, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { ownItems, readQueue, serverQueue, subscribeQueue, type QueuedItem } from "@/lib/offline-queue";
import { useSessionUser } from "./use-session-user";
import { readSent, serverSent, subscribeSent } from "@/lib/sent-items";

/**
 * A screen's figures from the server with what waits on this phone to be sent (and what was just
 * sent, until the fresh figures are in: lib/sent-items) laid over them, oldest first, so a change
 * shows the moment it is made, as an entry does on Home. `apply` lays one item over the figures
 * (lib/waiting-apply), leaving them as they are for anything not theirs or already in them; it
 * must be the same function each time (defined outside the component).
 */
export function useWaitingItems<P>(props: P, apply: (props: P, item: QueuedItem) => P): P {
  const queue = useSyncExternalStore(subscribeQueue, readQueue, serverQueue);
  const sent = useSyncExternalStore(subscribeSent, readSent, serverSent);
  const me = useSessionUser();
  return useMemo(() => {
    const waiting = ownItems(queue, me);
    if (!waiting.length && !sent.length) return props;
    const queued = new Set(waiting.map((x) => x.id));
    const items = [...sent.filter((x) => !queued.has(x.item.id) && (!me || x.item.owner === me)).map((x) => x.item), ...waiting];
    return items.reduce(apply, props);
  }, [props, queue, sent, me, apply]);
}

/**
 * The screen drawn from its figures with what waits laid over (useWaitingItems), and drawn again
 * only when that changes: the queue being read again, or who is signed in being found out, with
 * nothing waiting, used to draw the whole screen once more each time it opened.
 */
export function useWaitingView<P extends object>(props: P, apply: (props: P, item: QueuedItem) => P, View: ComponentType<P>): ReactNode {
  const shown = useWaitingItems(props, apply);
  return useMemo(() => createElement(View, shown), [View, shown]);
}
