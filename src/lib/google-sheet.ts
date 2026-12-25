/**
 * Google's own sign-in, inside the app (Google Identity Services): on Android Chrome 128 and later
 * a tap on its button raises Google's account sheet from the bottom of the screen, with no trip to
 * Google's page and its "to continue to …supabase.co". The ID token it gives is handed to
 * Supabase (signInWithIdToken). Where its script can't load, the app keeps its own button, which
 * goes to Google's page as before.
 *
 * The OAuth client is the one Supabase's Google sign-in uses (its id is public: it is in every
 * Google sign-in address). Google lets it be used only from origins listed for it in Google Cloud
 * (Authorized JavaScript origins): the app's own, and http://localhost plus http://localhost:3000.
 */
export const GOOGLE_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "992622767872-7f4o5hvlndsgtg4mjmjmnl4jr781n4g7.apps.googleusercontent.com";

/**
 * Where Google's button is shown: only the origins listed for the client in Google Cloud. Elsewhere
 * (a preview deploy, another port) Google would draw it empty, so the app's own button stays.
 */
const SHEET_ORIGINS = ["https://bdwallet.vercel.app", "http://localhost:3000", ...(process.env.NEXT_PUBLIC_GOOGLE_SHEET_ORIGINS ?? "").split(",").filter(Boolean)];

export function sheetAllowed(): boolean {
  return SHEET_ORIGINS.includes(window.location.origin);
}

const SCRIPT = "https://accounts.google.com/gsi/client";

type Gis = {
  accounts: {
    id: {
      initialize: (config: Record<string, unknown>) => void;
      renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
      cancel: () => void;
    };
  };
};

let loading: Promise<Gis> | null = null;

/** Google's script, loaded once for the visit. */
export function loadGis(): Promise<Gis> {
  const ready = (window as unknown as { google?: Gis }).google;
  if (ready?.accounts?.id) return Promise.resolve(ready);
  loading ??= new Promise<Gis>((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = SCRIPT;
    tag.async = true;
    tag.onload = () => {
      const g = (window as unknown as { google?: Gis }).google;
      if (g?.accounts?.id) resolve(g);
      else reject(new Error("gis"));
    };
    tag.onerror = () => {
      loading = null;
      tag.remove();
      reject(new Error("gis"));
    };
    document.head.appendChild(tag);
  });
  return loading;
}

/**
 * A fresh nonce: the raw one for Supabase, its SHA-256 (hex) for Google, which puts it in the
 * token; Supabase hashes the raw one and checks they match, so a token can't be replayed.
 */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const raw = btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, "");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hashed = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { raw, hashed };
}
