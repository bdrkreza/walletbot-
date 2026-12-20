"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ownItems, readQueue, serverQueue, sessionUserId, subscribeQueue, type QueuedItem } from "@/lib/offline-queue";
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
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => {
    void sessionUserId().then(setMe);
  }, []);
  return useMemo(() => {
    const waiting = ownItems(queue, me);
    if (!waiting.length && !sent.length) return props;
    const queued = new Set(waiting.map((x) => x.id));
    const items = [...sent.filter((x) => !queued.has(x.item.id) && (!me || x.item.owner === me)).map((x) => x.item), ...waiting];
    return items.reduce(apply, props);
  }, [props, queue, sent, me, apply]);
}
