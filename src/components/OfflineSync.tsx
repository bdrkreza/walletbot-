"use client";

import { ChevronRight, CloudOff, RefreshCw } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { changeDebt, deleteTx, saveEntry } from "@/app/[lang]/(app)/entry-actions";
import { offlineAction } from "@/lib/offline-actions";
import type { WalletId } from "@/lib/wallets";
import { deleteTransfer, saveTransfer } from "@/app/[lang]/(app)/transfer-actions";
import { bn, money } from "@/lib/format";
import { setKeptCopy } from "@/lib/page-copy";
import { askForDailyWarm, pageSavedAt, warmPages } from "@/lib/offline-pages";
import {
  absorbSent,
  askForSync,
  changedRow,
  copyForWorker,
  dequeue,
  ownItems,
  readQueue,
  serverQueue,
  sessionUserId,
  subscribeQueue,
  type ActionCall,
  unlive,
  type QueuedItem,
} from "@/lib/offline-queue";
import { useIsOffline } from "@/lib/use-offline";
import { useAppUI } from "./AppUI";
import { AI_PATHS } from "./HeaderBar";
import { useLang, useT } from "./LangProvider";
import OfflineQueueSheet from "./OfflineQueueSheet";
import { noteSent } from "@/lib/sent-items";
import { isStaleAppError, mendWithNewVersion } from "@/lib/new-version";
import { SAVED_EVENT } from "@/lib/saved-event";

/** Sends at most one tab's worth at a time: other tabs leave it to the one sending, and the
 * service worker (public/sw.js, same name) waits for it. */
const SYNC_LOCK = "walletbot:offline-sync";

async function oneTabAtATime(run: () => Promise<void>) {
  if (typeof navigator !== "undefined" && navigator.locks) {
    await navigator.locks.request(SYNC_LOCK, { ifAvailable: true }, async (lock) => {
      if (lock) await run();
    });
  } else {
    await run();
  }
}

/** "৳ 500 · খাবার", so a refused entry can be recognised and written again. */
const describe = (item: QueuedItem) =>
  item.kind === "action"
    ? [item.input.label, item.input.amount !== undefined ? money(item.input.amount) : ""].filter(Boolean).join(" · ")
    : item.kind === "transfer" || item.kind === "untransfer"
    ? `${money(item.input.amount)} · ${item.input.from} → ${item.input.to}`
    : item.kind === "debt"
      ? `${money(item.input.amount)} · ${item.input.person}`
      : item.kind === "delete"
        ? [money(item.input.amount), item.input.category, item.input.note].filter(Boolean).join(" · ")
        : [money(item.input.amount), item.input.category || item.input.person, item.input.note].filter(Boolean).join(" · ");

/** Makes a change kept from another screen (lib/offline-actions); one no longer known is dropped. */
async function sendAction(call: ActionCall): Promise<{ ok: boolean; message: string; retry?: boolean }> {
  const run = offlineAction(call.name);
  if (!run) return { ok: false, message: call.label };
  return run(...call.args);
}

/**
 * The offline bar, and the sender for entries saved without a connection: once the app is back
 * online they go to the server one by one, oldest first, only into the account they were made in.
 * Also registers the service worker that lets the app open without a connection.
 */
export default function OfflineSync() {
  const t = useT();
  const router = useRouter();
  const { toast, copyEntry } = useAppUI();
  const offline = useIsOffline();
  const allQueued = useSyncExternalStore(subscribeQueue, readQueue, serverQueue);
  const [me, setMe] = useState<string | null>(null);
  const queue = ownItems(allQueued, me);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const lang = useLang();
  const pathname = usePathname();
  const [savedAt, setSavedAt] = useState<number | null>(null);
  // Opened on the page kept on the phone, the fresh one still coming (see below).
  const [onCopy, setOnCopy] = useState(false);
  const [, startRefresh] = useTransition();
  // Some entries are still waiting though the app is online (the server didn't answer, or turned
  // one away for now): said in the bar, with a button to try again. `attempt` asks for that try.
  const [stalled, setStalled] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // The list of entries still waiting, opened from the bar.
  const [listOpen, setListOpen] = useState(false);

  // Signed in and online: let the service worker keep what is due. Asked again when the app goes
  // to the background, so the copy has what was just added (it decides whether anything is due).
  useEffect(() => {
    if (offline || !me) return;
    warmPages();
    const hidden = () => document.visibilityState === "hidden" && warmPages();
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, [offline, me]);

  // Offline, or opened on the kept copy: when the page on screen was saved, to say how old it may be.
  useEffect(() => {
    if (!offline && !onCopy) return;
    let live = true;
    void pageSavedAt(window.location.pathname).then((at) => live && setSavedAt(at));
    return () => {
      live = false;
    };
  }, [offline, onCopy, pathname]);

  // Read again when the connection comes back (the session may have been refreshed only now) and
  // whenever the signed-in account changes.
  useEffect(() => {
    void sessionUserId().then(setMe);
  }, [offline]);
  useEffect(() => {
    // The Supabase library loaded after the screen is up (it is the app's biggest piece).
    let stop: (() => void) | undefined;
    let live = true;
    void import("@/lib/supabase/client").then(({ createClient }) => {
      if (!live) return;
      const { data } = createClient().auth.onAuthStateChange(() => void sessionUserId().then(setMe));
      stop = () => data.subscription.unsubscribe();
    });
    return () => {
      live = false;
      stop?.();
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then(askForDailyWarm, () => {});
  }, []);

  // What the service worker sent while the app was closed or in the background: off the list,
  // and said once, as the app says it for what it sends itself.
  const absorb = useEffectEvent(async () => {
    const n = await absorbSent();
    if (!n) return;
    warmPages({ core: true });
    toast(t(`অফলাইনের ${bn(n)}টি হিসাব সেভ হয়েছে`, `${n} offline ${n === 1 ? "entry" : "entries"} saved`));
    router.refresh();
  });
  useEffect(() => {
    // First what was sent, then the worker gets the list as it now stands (also the first copy of
    // a list kept before this version of the app).
    void absorb().finally(() => copyForWorker());
    const shown = () => document.visibilityState === "visible" && void absorb();
    document.addEventListener("visibilitychange", shown);
    // The worker just sent some (or tried): take them off, and try what is left.
    const fromWorker = (e: MessageEvent) => {
      if (e.data?.type !== "offline-sync") return;
      void absorb();
      setAttempt((a) => a + 1);
    };
    navigator.serviceWorker?.addEventListener("message", fromWorker);
    return () => {
      document.removeEventListener("visibilitychange", shown);
      navigator.serviceWorker?.removeEventListener("message", fromWorker);
    };
  }, []);

  // Opened on the copy kept on the phone (sw.js shows it at once, as the server may be asleep):
  // the fresh page, once in, replaces it in place, quietly, keeping the scroll. Asked once on
  // opening too, as the worker's word may come before anything here listens.
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    let done = false;
    const fromWorker = (e: MessageEvent) => {
      const type = e.data?.type;
      if (done) return;
      if (type === "page-copy") {
        setOnCopy(true);
        setKeptCopy(true);
      }
      else if (type === "page-copy-only") {
        // No connection after all: the offline bar says how old the copy is.
        done = true;
        setOnCopy(false);
      } else if (type === "page-fresh") {
        done = true;
        setOnCopy(false);
        setKeptCopy(false);
        startRefresh(() => router.refresh());
      }
    };
    sw.addEventListener("message", fromWorker);
    sw.controller?.postMessage({ type: "fresh?" });
    return () => sw.removeEventListener("message", fromWorker);
  }, [router]);

  // Stalled: tried again whenever the app comes back to the screen.
  useEffect(() => {
    if (!stalled) return;
    const shown = () => document.visibilityState === "visible" && setAttempt((a) => a + 1);
    document.addEventListener("visibilitychange", shown);
    return () => document.removeEventListener("visibilitychange", shown);
  }, [stalled]);

  useEffect(() => {
    if (offline || !me || queue.length === 0 || busy.current) return;
    busy.current = true;
    setSending(true);
    setStalled(false);
    void (async () => {
      let sent = 0;
      // Saved in the background as they were made (live): no word of offline, but what the
      // server warns of (a budget passed, a wallet running low) is said.
      let liveSent = 0;
      // Of those, ones with nothing laid over the screen meanwhile (a due, a transfer, a goal's
      // deposit...): the screen is asked for again once they are saved.
      let liveUnshown = false;
      const warnings: string[] = [];
      let waiting = false;
      const refused: string[] = [];
      // Changes to saved entries that found them changed or deleted elsewhere meanwhile.
      const overtaken: string[] = [];
      await oneTabAtATime(async () => {
        // The service worker may have sent some meanwhile: those are off the list, and saved.
        sent += await absorbSent();
        // Read again inside the lock: another tab may have sent some meanwhile.
        for (const listed of ownItems(readQueue(), me)) {
          // As it stands now: changed or deleted in the list while the ones before it were sent.
          const item = readQueue().find((x) => x.id === listed.id);
          if (!item) continue;
          try {
            // The item's id becomes the row's id, so a second send of it saves nothing new.
            // A change to a saved entry carries when the phone last saw it (`base`), so it is made
            // only if nobody changed the entry since.
            const res =
              item.kind === "entry"
                ? await saveEntry({ ...item.input, clientId: item.id, base: item.base })
                : item.kind === "delete"
                  ? await deleteTx(item.input.id, item.base)
                  : item.kind === "debt"
                    ? await changeDebt(item.input.id, item.input.set, item.base ?? "")
                    : item.kind === "untransfer"
                      ? await deleteTransfer(item.input.id, item.base)
                      : item.kind === "action"
                        ? await sendAction(item.input)
                        : await saveTransfer({ ...item.input, clientId: item.id });
            if (res.ok) {
              dequeue(item.id);
              // Stays on the screen until its fresh figures are in (lib/sent-items).
              if (item.kind === "action" || item.kind === "transfer" || item.kind === "debt" || item.kind === "untransfer" || (item.kind === "entry" && item.input.mode === "due")) noteSent(item);
              if (item.live) {
                liveSent++;
                if (item.kind !== "entry" || item.input.mode === "due") liveUnshown = true;
                if ("warning" in res && typeof res.warning === "string" && res.warning) warnings.push(res.warning);
              } else sent++;
            } else if (res.retry) {
              // Not saved for a passing reason: kept, and the rest wait behind it, oldest first.
              waiting = true;
              break;
            } else if (item.live && item.kind === "entry" && !item.input.id && (item.input.mode === "expense" || item.input.mode === "income")) {
              // A new entry the server turned away (say, its category was deleted meanwhile): the
              // sheet opens again with it filled in, and says why.
              dequeue(item.id);
              const e = item.input;
              copyEntry({ id: "", kind: e.mode as "expense" | "income", amount: e.amount, category: e.category ?? "", sub: e.sub ?? null, wallet: (e.wallet ?? "cash") as WalletId, date: e.date, note: e.note });
              toast(res.message);
            } else {
              // Refused for what it holds (say, its category was deleted since): it can never go
              // through as it is, so say exactly which one, for it to be written again.
              dequeue(item.id);
              if (changedRow(item) || item.kind === "debt" || item.kind === "untransfer" || item.kind === "action") overtaken.push(`${describe(item)}: ${res.message}`);
              else refused.push(`${describe(item)}: ${res.message}`);
            }
          } catch (error) {
            // No answer (still no connection, or the server failed): kept, to try again. Or this
            // copy is older than the server (its Server Actions gone with a new version): the new
            // one is put in, and sends it (lib/new-version).
            if (isStaleAppError(error)) void mendWithNewVersion();
            waiting = true;
            break;
          }
        }
        // What couldn't go now waits as anything made offline does, marked and listed.
        if (waiting) unlive();
      });
      busy.current = false;
      setSending(false);
      setStalled(waiting);
      // Still waiting: the phone tries again in the background, even if the app is closed now.
      if (waiting) askForSync();
      // Saved: Next dropped the screens it had fetched ahead, and the tabs fetch theirs again (BottomNav).
      if (sent || liveSent) window.dispatchEvent(new Event(SAVED_EVENT));
      if (sent) {
        // The kept pages don't have these yet.
        warmPages({ core: true });
        toast(t(`অফলাইনের ${bn(sent)}টি হিসাব সেভ হয়েছে`, `${sent} offline ${sent === 1 ? "entry" : "entries"} saved`));
        router.refresh();
      } else if (liveSent) {
        warmPages({ core: true });
        if (liveUnshown) router.refresh();
      }
      if (warnings.length) toast(`⚠ ${[...new Set(warnings)].join(" · ")}`);
      if (overtaken.length) {
        toast(t(`এই বদল রাখা হয়নি: ${overtaken.join("; ")}`, `This change was not kept: ${overtaken.join("; ")}`));
        router.refresh();
      }
      if (refused.length) {
        toast(t(`এই হিসাব সেভ হয়নি, আবার লিখুন: ${refused.join("; ")}`, `Not saved, please add again: ${refused.join("; ")}`));
      }
    })();
  }, [offline, me, queue.length, attempt, router, t, toast, copyEntry]);

  const list = listOpen && <OfflineQueueSheet items={queue} locked={sending} onClose={() => setListOpen(false)} />;
  const see = (
    <span className="ml-1 inline-flex shrink-0 items-center rounded-full bg-white/15 px-2 py-0.5 font-bold">
      {t("দেখুন", "View")}
      <ChevronRight className="h-3 w-3" />
    </span>
  );

  const locale = lang === "bn" ? "bn-BD" : "en-GB";
  /** When the page on screen was saved: a time today, or a date. */
  const savedLabel = (at: number) =>
    new Date(at).toDateString() === new Date().toDateString()
      ? t(`আজ ${new Date(at).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}`, `today ${new Date(at).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}`)
      : new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  // Saving what was just made with a connection, or the fresh page replacing the kept one: done
  // quietly, as an app does; only what truly waits is said.
  const quiet = queue.every((x) => x.live);
  if (!offline && (!sending || quiet)) {
    if (!stalled || queue.length === 0) return list || null;
    return (
      <>
        <div role="status" className="flex shrink-0 items-center justify-center gap-2 bg-amber-100 px-3 py-1.5 text-[11px] font-semibold text-amber-900">
          <CloudOff className="h-3.5 w-3.5 shrink-0" />
          <button type="button" onClick={() => setListOpen(true)} className="text-left underline decoration-amber-900/40 underline-offset-2">
            {t(`অফলাইনের ${bn(queue.length)}টি হিসাব এখনো সেভ হয়নি`, `${queue.length} offline ${queue.length === 1 ? "entry is" : "entries are"} not saved yet`)}
          </button>
          <button type="button" onClick={() => setAttempt((a) => a + 1)} className="shrink-0 rounded-lg bg-amber-900 px-2.5 py-1 font-bold text-white">
            {t("আবার চেষ্টা", "Try again")}
          </button>
        </div>
        {list}
      </>
    );
  }
  const saved = offline && savedAt ? savedLabel(savedAt) : null;
  // Offline with entries waiting (and not on the AI pages, which say something else): the bar
  // opens their list.
  const opens = offline && queue.length > 0 && !AI_PATHS.includes(pathname);
  const Bar = opens ? "button" : "div";
  return (
    <>
      <Bar
        {...(opens ? { type: "button" as const, onClick: () => setListOpen(true) } : { role: "status" })}
        className="flex w-full shrink-0 flex-col items-center justify-center bg-slate-800 px-3 py-1.5 text-center text-[11px] font-semibold text-white"
      >
        <span className="flex items-center gap-2">
          {offline ? <CloudOff className="h-3.5 w-3.5 shrink-0" /> : <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />}
          {offline
            ? AI_PATHS.includes(pathname)
              ? // The AI chat and voice can't work offline: say so, and where entries still go in.
                t("অফলাইন · AI চ্যাট নেট ছাড়া চলে না · + চেপে হিসাব যোগ করুন, নেট এলে সেভ হবে", "Offline · the AI chat needs a connection · tap + to add an entry; it saves when you're back")
              : queue.length
              ? <>
                  {t(`অফলাইন · ${bn(queue.length)}টি হিসাব নেট এলে সেভ হবে`, `Offline · ${queue.length} ${queue.length === 1 ? "entry" : "entries"} will save when you're back online`)}
                  {see}
                </>
              : t("অফলাইন · হিসাব লিখতে পারবেন, নেট এলে সেভ হবে", "Offline · you can still add entries; they'll save when you're back online")
            : t("অফলাইনের হিসাব সেভ হচ্ছে…", "Saving offline entries…")}
        </span>
        {saved && <span className="font-normal text-slate-300">{t(`শেষ আপডেট হওয়া ডেটা দেখাচ্ছে: ${saved}`, `Showing data from ${saved}`)}</span>}
      </Bar>
      {list}
    </>
  );
}
