/** Server push for the nightly reminder: this phone's subscription, kept on the server. */

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

export const pushSupported = () =>
  typeof window !== "undefined" && !!KEY && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function keyBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

/** Whether this phone already gets the nightly reminder. */
export async function pushEnabled(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const reg = await registration();
  return !!(await reg?.pushManager.getSubscription());
}

export type PushResult = "on" | "denied" | "unsupported" | "failed";

export async function enablePush(lang: "bn" | "en"): Promise<PushResult> {
  if (!pushSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "failed";
  const reg = await registration();
  if (!reg) return "unsupported";
  try {
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY!) }));
    const res = await fetch("/api/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscription: sub.toJSON(), lang }),
    });
    return res.ok ? "on" : "failed";
  } catch {
    return "failed";
  }
}

export async function disablePush(): Promise<boolean> {
  const reg = pushSupported() ? await registration() : null;
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return true;
  try {
    await fetch("/api/push", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    });
  } catch {
    // The server drops it anyway once the push service says it is gone.
  }
  return sub.unsubscribe();
}
