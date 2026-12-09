"use client";

import { CloudOff, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { saveEntry } from "@/app/[lang]/(app)/entry-actions";
import { saveTransfer } from "@/app/[lang]/(app)/transfer-actions";
import { bn } from "@/lib/format";
import { dequeue, readQueue, serverQueue, subscribeQueue } from "@/lib/offline-queue";
import { useIsOffline } from "@/lib/use-offline";
import { useAppUI } from "./AppUI";
import { useT } from "./LangProvider";

/**
 * The offline bar, and the sender for entries saved without a connection: once the app is back
 * online they go to the server one by one, oldest first. Also registers the service worker that
 * lets the app open without a connection.
 */
export default function OfflineSync() {
  const t = useT();
  const router = useRouter();
  const { toast } = useAppUI();
  const offline = useIsOffline();
  const queue = useSyncExternalStore(subscribeQueue, readQueue, serverQueue);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);

  useEffect(() => {
    if (offline || queue.length === 0 || busy.current) return;
    busy.current = true;
    setSending(true);
    void (async () => {
      let sent = 0;
      let failed = 0;
      for (const item of readQueue()) {
        try {
          const res = item.kind === "entry" ? await saveEntry(item.input) : await saveTransfer(item.input);
          // A rejected entry (e.g. its category was deleted) would never go through: drop it and say so.
          dequeue(item.id);
          if (res.ok) sent++;
          else failed++;
        } catch {
          break; // Still no connection: try again next time.
        }
      }
      busy.current = false;
      setSending(false);
      if (sent) {
        toast(t(`অফলাইনের ${bn(sent)}টি হিসাব সেভ হয়েছে`, `${sent} offline ${sent === 1 ? "entry" : "entries"} saved`));
        router.refresh();
      }
      if (failed) toast(t(`${bn(failed)}টি অফলাইন হিসাব সেভ করা যায়নি`, `${failed} offline ${failed === 1 ? "entry" : "entries"} couldn't be saved`));
    })();
  }, [offline, queue.length, router, t, toast]);

  if (!offline && !sending) return null;
  return (
    <div role="status" className="flex shrink-0 items-center justify-center gap-2 bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-white">
      {offline ? <CloudOff className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
      {offline
        ? queue.length
          ? t(`অফলাইন · ${bn(queue.length)}টি হিসাব নেট এলে সেভ হবে`, `Offline · ${queue.length} ${queue.length === 1 ? "entry" : "entries"} will save when you're back online`)
          : t("অফলাইন · হিসাব লিখতে পারবেন, নেট এলে সেভ হবে", "Offline · you can still add entries; they'll save when you're back online")
        : t("অফলাইনের হিসাব সেভ হচ্ছে…", "Saving offline entries…")}
    </div>
  );
}
