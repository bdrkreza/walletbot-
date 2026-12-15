import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Files a browser fetches without a session (icons, the install manifest and its screenshots,
  // the service worker)
  // skip the login check. They are named one by one: a pattern like "any .png" also let
  // /anything.png reach the app's pages (and their server actions) without the check.
  matcher: [
    "/((?!_next/static/|_next/image$|favicon\\.ico$|icon\\.svg$|apple-icon\\.png$|manifest\\.webmanifest$|sw\\.js$|icons/icon-[a-z0-9-]+\\.png$|screenshots/[a-z]+\\.png$|(?:file|globe|next|vercel|window)\\.svg$).*)",
  ],
};
