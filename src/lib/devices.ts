/**
 * The phones and browsers an account is signed in on (table `devices`). Each browser keeps a
 * random key of its own (`deviceKey`, browser only); the server names the phone from the request.
 */

/** How long after signing in a phone the account had not seen counts as a new login. */
export const NEW_LOGIN_MS = 10 * 60 * 1000;

/** A device as the Account page lists it. */
export interface DeviceInfo {
  id: string;
  key: string;
  label: string;
  /** ISO time the app was last opened on it. */
  seen: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isDeviceKey = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** "Android · Chrome", "iPhone · Safari", "Windows · Edge": enough to tell one's phones apart. */
export function deviceLabel(ua: string): string {
  const system = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && /Mobile/.test(ua))
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Macintosh|Mac OS X/.test(ua)
            ? "Mac"
            : /CrOS/.test(ua)
              ? "Chromebook"
              : /Linux/.test(ua)
                ? "Linux"
                : "";
  const browser = /EdgA?\//.test(ua)
    ? "Edge"
    : /SamsungBrowser\//.test(ua)
      ? "Samsung Internet"
      : /OPR\/|Opera/.test(ua)
        ? "Opera"
        : /Firefox\/|FxiOS\//.test(ua)
          ? "Firefox"
          : /CriOS\/|Chrome\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "";
  return [system, browser].filter(Boolean).join(" · ") || "Browser";
}

const KEY_NAME = "walletbot:device";

/** This browser's own key, made the first time it is asked for. Null where storage is blocked. */
export function deviceKey(): string | null {
  try {
    let key = localStorage.getItem(KEY_NAME);
    if (!isDeviceKey(key)) {
      key = crypto.randomUUID();
      localStorage.setItem(KEY_NAME, key);
    }
    return key;
  } catch {
    return null;
  }
}
