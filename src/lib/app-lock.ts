/*
 * App lock: a PIN (and optionally the phone's fingerprint or face unlock) asked for when the app
 * opens, and again after it has been in the background for a while.
 *
 * It is a lock on this phone's screen, like a banking app's, kept in this browser only: the PIN
 * is stored as a salted PBKDF2 hash, never as itself. It does not protect the account, which
 * still needs its own login; a forgotten PIN is reset by logging out and in again.
 */

const LOCK_KEY = "walletbot:lock";
const UNLOCKED_KEY = "walletbot:unlocked";
/** Background time after which the PIN is asked again. */
export const RELOCK_MS = 60_000;

/*
 * Wrong PINs. A 4-digit PIN is one of 10,000, so guessing has to be slow: the first FREE_TRIES
 * wrong ones cost nothing, the next one a 30 second wait, and each one after that twice the wait
 * before it, up to 15 minutes. The count is kept in this browser, so closing and opening the app
 * does not start it over; the right PIN, the fingerprint or a fresh login does.
 */
const TRIES_KEY = "walletbot:lock-tries";
export const FREE_TRIES = 5;
const FIRST_WAIT_MS = 30_000;
const LONGEST_WAIT_MS = 15 * 60_000;

function tries(): { n: number; until: number } {
  try {
    const t = JSON.parse(localStorage.getItem(TRIES_KEY) ?? "null") as { n?: unknown; until?: unknown } | null;
    return { n: typeof t?.n === "number" ? t.n : 0, until: typeof t?.until === "number" ? t.until : 0 };
  } catch {
    return { n: 0, until: 0 };
  }
}

/** Seconds until a PIN may be tried again; 0 when one may be tried now. */
export function pinWait(): number {
  const { until } = tries();
  // A wait longer than the longest there is means the clock was moved back: count from now.
  return Math.ceil(Math.min(Math.max(0, until - Date.now()), LONGEST_WAIT_MS) / 1000);
}

/** Wrong PINs still free before the waits begin. */
export const pinTriesLeft = () => Math.max(0, FREE_TRIES - tries().n);

/** Notes a wrong PIN and starts the wait it has earned, if any. */
export function wrongPin() {
  const n = tries().n + 1;
  const wait = n < FREE_TRIES ? 0 : Math.min(FIRST_WAIT_MS * 2 ** (n - FREE_TRIES), LONGEST_WAIT_MS);
  try {
    localStorage.setItem(TRIES_KEY, JSON.stringify({ n, until: wait ? Date.now() + wait : 0 }));
  } catch {
    // Storage blocked: nothing to count in.
  }
  waitListeners.forEach((l) => l());
}

function forgetWrongPins() {
  try {
    localStorage.removeItem(TRIES_KEY);
  } catch {
    // Nothing to clear.
  }
  waitListeners.forEach((l) => l());
}

const waitListeners = new Set<() => void>();
/** For useSyncExternalStore on pinWait: told every second while subscribed, so a countdown moves. */
export function subscribePinWait(onChange: () => void) {
  waitListeners.add(onChange);
  const tick = setInterval(onChange, 1000);
  return () => {
    waitListeners.delete(onChange);
    clearInterval(tick);
  };
}

interface StoredLock {
  salt: string;
  hash: string;
  /** WebAuthn credential id (base64url) for fingerprint / face unlock, if set up. */
  bio?: string;
  /** How many digits the PIN has (locks set up before this was kept: unknown). */
  len?: number;
}

/** Adds the "locked" class before the first paint, so nothing shows before the PIN. */
export const LOCK_SCRIPT = `(function(){try{if(localStorage.getItem(${JSON.stringify(LOCK_KEY)})&&!sessionStorage.getItem(${JSON.stringify(UNLOCKED_KEY)}))document.documentElement.classList.add("locked")}catch(e){}})()`;

const b64 = (bytes: ArrayBuffer | Uint8Array) => {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return btoa(String.fromCharCode(...arr)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64 = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

function read(): StoredLock | null {
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    return raw ? (JSON.parse(raw) as StoredLock) : null;
  } catch {
    return null;
  }
}

function write(lock: StoredLock | null) {
  if (lock) localStorage.setItem(LOCK_KEY, JSON.stringify(lock));
  else localStorage.removeItem(LOCK_KEY);
  listeners.forEach((l) => l());
}

async function hashPin(pin: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: salt as BufferSource, iterations: 200_000, hash: "SHA-256" }, key, 256);
  return b64(bits);
}

export const isValidPin = (pin: string) => /^\d{4,6}$/.test(pin);

/** "none", "pin" or "bio" (PIN plus fingerprint); a stable string for useSyncExternalStore. */
export function lockState(): "none" | "pin" | "bio" {
  const lock = read();
  return !lock ? "none" : lock.bio ? "bio" : "pin";
}

const listeners = new Set<() => void>();
export function subscribeLock(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export async function setPin(pin: string) {
  if (!isValidPin(pin)) throw new Error("invalid pin");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  write({ salt: b64(salt), hash: await hashPin(pin, salt), bio: read()?.bio, len: pin.length });
  markUnlocked();
}

export async function checkPin(pin: string): Promise<boolean> {
  const lock = read();
  if (!lock) return true;
  // While a wait is on, no PIN is even looked at.
  if (pinWait() > 0) return false;
  return (await hashPin(pin, unb64(lock.salt))) === lock.hash;
}

/** The PIN's number of digits, or null when not known. */
export const pinLength = () => read()?.len ?? null;

export function removeLock() {
  write(null);
  forgetWrongPins();
}

export function markUnlocked() {
  try {
    sessionStorage.setItem(UNLOCKED_KEY, "1");
  } catch {
    // Storage blocked: asked again on the next load.
  }
  forgetWrongPins();
  document.documentElement.classList.remove("locked");
}

export function markLocked() {
  try {
    sessionStorage.removeItem(UNLOCKED_KEY);
  } catch {
    // Nothing to clear.
  }
  document.documentElement.classList.add("locked");
}

export const isLocked = () => !!read() && document.documentElement.classList.contains("locked");

/** Whether this phone can unlock with a fingerprint or face (a platform authenticator). */
export async function bioAvailable(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

/** Registers the phone's fingerprint / face unlock for this app. Needs a PIN first, as the fallback. */
export async function enableBio(label: string): Promise<boolean> {
  const lock = read();
  if (!lock) return false;
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: "My Wallet", id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: label, displayName: label },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) return false;
  write({ ...lock, bio: b64(cred.rawId) });
  return true;
}

export function disableBio() {
  const lock = read();
  if (lock) write({ salt: lock.salt, hash: lock.hash });
}

/** Asks for the fingerprint / face; true when the phone confirmed it is the owner. */
export async function unlockWithBio(): Promise<boolean> {
  const id = read()?.bio;
  if (!id) return false;
  try {
    const res = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rpId: location.hostname,
        allowCredentials: [{ type: "public-key", id: unb64(id) as BufferSource }],
        userVerification: "required",
        timeout: 60_000,
      },
    });
    return !!res;
  } catch {
    return false;
  }
}
