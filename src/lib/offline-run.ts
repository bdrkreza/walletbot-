import { haptic } from "./haptic";
import type { T } from "./i18n";
import { CREATES, OFFLINE_ACTIONS, type OfflineActionName } from "./offline-actions";
import { enqueue, readQueue, type ActionCall } from "./offline-queue";
import { safeAction } from "./safe-action";

type Result = { ok: boolean; message: string; retry?: boolean; conflict?: boolean };

/**
 * Runs one of the changes that may wait (lib/offline-actions): at once with a connection, else
 * kept on the phone and made once back online (`kept` in the answer, which reads as saved).
 * `label` (and `amount`) is what the waiting list shows of it. `offlineArgs`, when given, is what
 * is kept instead of `args`: what the phone saw, for a change made only if that still holds.
 */
export async function runOrKeep<N extends OfflineActionName>(
  name: N,
  args: Parameters<(typeof OFFLINE_ACTIONS)[N]>,
  t: T,
  show: { label: string; amount?: number; offlineArgs?: unknown[] },
): Promise<Result & { kept?: boolean }> {
  const run = OFFLINE_ACTIONS[name] as unknown as (...a: unknown[]) => Promise<Result>;
  if (navigator.onLine) return safeAction(() => run(...args), t);
  const id = crypto.randomUUID();
  let kept: unknown[] = show.offlineArgs ?? args;
  // Something new gets its id here, so a second send of it saves it once.
  const first = kept[0] as { id?: unknown } | undefined;
  if (CREATES.has(name) && first && typeof first === "object" && !first.id) kept = [{ ...first, clientId: id }, ...kept.slice(1)];
  await enqueue({ id, kind: "action", input: { name, args: kept, label: show.label, amount: show.amount } });
  haptic("success");
  return { ok: true, kept: true, message: t("নেট এলে সেভ হবে", "Saves when you're back online") };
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
