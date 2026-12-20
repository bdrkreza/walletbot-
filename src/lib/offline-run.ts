import { haptic } from "./haptic";
import type { T } from "./i18n";
import { CREATES, type OFFLINE_ACTIONS, type OfflineActionName } from "./offline-actions";
import { enqueue, readQueue, type ActionCall } from "./offline-queue";
import { safeAction } from "./safe-action";

type Result = { ok: boolean; message: string; retry?: boolean; conflict?: boolean };

/**
 * Makes one of the changes on the other screens (lib/offline-actions) without making anyone wait:
 * it is kept on the phone and the answer comes at once, so the form closes; the sender
 * (components/OfflineSync) saves it a moment later (with a connection: at once, quietly, as a
 * "live" item; without: once back online). The screen shows it once saved, and anything the server
 * turns away is said then. `label` (and `amount`) is what the waiting list shows of it. `seen`,
 * when given, is what is kept instead of `args`: what the phone saw, for a change made only if
 * that still holds (and so made once). `done` is said at once (default "saved").
 */
export async function runOrKeep<N extends OfflineActionName>(
  name: N,
  args: Parameters<(typeof OFFLINE_ACTIONS)[N]>,
  t: T,
  show: { label: string; amount?: number; offlineArgs?: unknown[]; done?: string },
): Promise<Result & { kept?: boolean }> {
  const online = navigator.onLine;
  const id = crypto.randomUUID();
  let kept: unknown[] = show.offlineArgs ?? args;
  // Something new gets its id here, so a second send of it saves it once.
  const first = kept[0] as { id?: unknown } | undefined;
  if (CREATES.has(name) && first && typeof first === "object" && !first.id) kept = [{ ...first, clientId: id }, ...kept.slice(1)];
  await enqueue({ id, kind: "action", input: { name, args: kept, label: show.label, amount: show.amount }, live: online });
  haptic("success");
  return {
    ok: true,
    kept: true,
    message: online ? (show.done ?? t("সেভ হয়েছে", "Saved")) : t("নেট এলে সেভ হবে", "Saves when you're back online"),
  };
}

/** The changes of that name still waiting for one thing (its id first among what they were given). */
export function waitingCalls(name: OfflineActionName, id: string): ActionCall[] {
  return readQueue().flatMap((x) => (x.kind === "action" && x.input.name === name && x.input.args[0] === id ? [x.input] : []));
}

/**
 * For a change that can't wait (categories, splitting a bill: what they make is used at once):
 * without a connection it says so plainly, and what was typed stays; else it runs as usual.
 */
export async function onlineOnly<R extends Result>(t: T, call: () => Promise<R>): Promise<R | { ok: false; message: string }> {
  if (!navigator.onLine) return { ok: false, message: t("এটার জন্য নেট লাগবে। নেট এলে আবার চেষ্টা করুন।", "This needs a connection. Try again once you're back online.") };
  return safeAction(call, t);
}
