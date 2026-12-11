import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * The password-reset link mailed to a recovery email (login/actions.ts). Opening the link (GET)
 * only shows a button: mail apps and virus scanners open links by themselves, and the link works
 * once, so a GET that used it up would leave the user with a dead link. The button POSTs it,
 * which signs the user in and goes on to set a new password.
 */
const TOKEN = /^[A-Za-z0-9_-]{10,200}$/;

const page = (token: string) => `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>My Wallet</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; font-family: system-ui, sans-serif; background: #f4f7f6; color: #10231b; }
  main { max-width: 22rem; padding: 2rem 1.5rem; text-align: center; }
  h1 { font-size: 1.35rem; margin: 0 0 .5rem; }
  p { color: #52625a; margin: 0 0 1.5rem; line-height: 1.5; }
  button { width: 100%; min-height: 3.25rem; border: 0; border-radius: 999px; background: #12805a; color: #fff; font-size: 1.05rem; font-weight: 600; cursor: pointer; }
</style>
</head>
<body>
<main>
  <h1>নতুন পাসওয়ার্ড দিন</h1>
  <p>পাসওয়ার্ড বদলাতে নিচের বাটনে চাপুন।<br>Tap the button to set a new password.</p>
  <form method="post" action="/auth/confirm">
    <input type="hidden" name="token_hash" value="${token}">
    <button type="submit">চালিয়ে যান · Continue</button>
  </form>
</main>
</body>
</html>`;

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const token = searchParams.get("token_hash") ?? "";
  if (searchParams.get("type") !== "recovery" || !TOKEN.test(token)) return NextResponse.redirect(`${origin}/login?error=reset`);
  return new NextResponse(page(token), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

export async function POST(request: Request) {
  const { origin } = new URL(request.url);
  // Only this app's own button: another site posting a token of its choosing would sign the
  // visitor in to someone else's account.
  const from = request.headers.get("origin");
  if (from && from !== origin) return NextResponse.redirect(`${origin}/login?error=reset`, { status: 303 });
  const form = await request.formData().catch(() => null);
  const token = String(form?.get("token_hash") ?? "");
  if (TOKEN.test(token)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: token });
    if (!error) return NextResponse.redirect(`${origin}/reset-password`, { status: 303 });
  }
  return NextResponse.redirect(`${origin}/login?error=reset`, { status: 303 });
}
