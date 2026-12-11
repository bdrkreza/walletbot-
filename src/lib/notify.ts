/** Browser notifications for reminders, shown while the app is open (no server push). */

export const notifySupported = () => typeof window !== "undefined" && "Notification" in window;

export async function askNotifyPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!notifySupported()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  return Notification.requestPermission();
}

/**
 * Shows a notification once per day per tag. Goes through the service worker when there is one
 * (phones only allow it that way), else straight from the page.
 */
export async function notifyOnce(tag: string, title: string, body: string, url = "/") {
  if (!notifySupported() || Notification.permission !== "granted") return;
  const key = `walletbot:notified:${tag}`;
  const today = new Date().toDateString();
  try {
    if (localStorage.getItem(key) === today) return;
    localStorage.setItem(key, today);
  } catch {
    // Storage blocked: show it anyway.
  }
  const options: NotificationOptions = { body, tag, icon: "/icons/icon-192.png", badge: "/icons/icon-badge-96.png", data: { url } };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return void (await reg.showNotification(title, options));
  } catch {
    // Fall through to a page notification.
  }
  try {
    new Notification(title, options);
  } catch {
    // Some phones allow notifications only from a service worker.
  }
}
