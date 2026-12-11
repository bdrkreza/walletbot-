import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Pages a sign-in link may go on to; anything else goes home (no redirect to other sites). */
const NEXT_PAGES = ["/reset-password"];

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next && NEXT_PAGES.includes(next) ? next : "/"}`);
    }
  }
  // A password-reset link that has expired or was opened in another browser.
  if (next === "/reset-password") return NextResponse.redirect(`${origin}/login?error=reset`);

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
