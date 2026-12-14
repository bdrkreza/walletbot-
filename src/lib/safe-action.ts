import { unstable_rethrow } from "next/navigation";
import type { T } from "./i18n";

type Result = { ok: boolean; message: string };

/**
 * Calls a Server Action from a screen without letting a lost connection take the screen down.
 * Unguarded, a call that can't reach the server throws, the error screen replaces the page, and
 * whatever the person typed is gone. Here it comes back as an ordinary failed result instead,
 * shown where that screen shows its other errors, with the form still filled in.
 * Next's own redirect and not-found signals still go through.
 */
export async function safeAction<R extends Result>(call: () => Promise<R>, t: T): Promise<R | (Partial<R> & { ok: false; message: string })> {
  try {
    return await call();
  } catch (error) {
    unstable_rethrow(error);
    console.error("server action failed", error);
    return {
      ok: false,
      message: t(
        "সার্ভারে পৌঁছানো গেল না, নেট সংযোগ দেখুন। আপনার লেখা রয়ে গেছে, একটু পরে আবার চেষ্টা করুন।",
        "Couldn't reach the server: check your connection. What you entered is still here, so try again in a moment.",
      ),
    } as Partial<R> & { ok: false; message: string };
  }
}
