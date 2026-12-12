import { NextResponse } from "next/server";

/**
 * Something shared into the installed app (manifest share_target). On the phone the service worker
 * answers this and hands a photo to the chat; this runs only when it did not (the app was just
 * installed, or the worker was not running yet). Text still reaches the chat. A photo cannot be
 * passed on from here, so the chat says so and offers the gallery button instead.
 */
export async function POST(request: Request) {
  const to = new URL("/chat", request.url);
  const form = await request.formData().catch(() => null);
  if (form) {
    const photo = form.get("photo");
    if (photo && typeof photo !== "string" && photo.size > 0) {
      to.searchParams.set("shared", "missed");
    } else {
      for (const key of ["title", "text"]) {
        const value = form.get(key);
        if (typeof value === "string" && value.trim()) to.searchParams.set(key, value.slice(0, 1000));
      }
    }
  }
  return NextResponse.redirect(to, 303);
}
