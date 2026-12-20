import type { CookieOptions } from "@supabase/ssr";

/**
 * How long a phone stays signed in without the app being opened. Supabase signs each request with
 * a short access token (about an hour) and swaps it for a new one with the refresh token kept in
 * the cookie; every swap writes the cookie again, so the 30 days start over whenever the app is
 * used. Left unopened for 30 days, the cookie is gone and the next visit asks for the password.
 */
export const SESSION_DAYS = 30;
const SESSION_SECONDS = SESSION_DAYS * 24 * 60 * 60;

/**
 * The cookie options @supabase/ssr hands over, with its fixed 400 days cut to SESSION_DAYS.
 * A cookie being removed (maxAge 0) is left alone.
 */
export function sessionCookie<T extends CookieOptions>(options: T): T {
  if (options.maxAge === 0) return options;
  return { ...options, maxAge: Math.min(options.maxAge ?? SESSION_SECONDS, SESSION_SECONDS) };
}
