import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { sessionCookie } from "./session";

export async function createClient() {
  const cookieStore = await cookies();
  // supabase-js reads Date.now() (session expiry checks). With Cache Components that must not
  // run during prerendering, so mark everything after this as request-time work.
  await io();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, sessionCookie(options)),
            );
          } catch {
            // Called from a Server Component: cookies can't be set there.
            // Safe to ignore because proxy.ts refreshes the session.
          }
        },
      },
    },
  );
}
