import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { normalizePhone, phoneFromEmail } from "@/lib/phone";

const PUBLIC_PATHS = ["/login", "/auth"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Refreshes the token if needed and checks its signature against the project's public key
  // (fetched once, then cached), so most requests make no round trip to Supabase Auth.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p));

  // Personal app: when ALLOWED_EMAILS is set, only those accounts may use it.
  // Entries are emails (Google or password) or phone numbers (01XXXXXXXXX). Without this, anyone
  // could sign up and spend the Anthropic budget.
  const allowed = [process.env.ALLOWED_EMAILS, process.env.ALLOWED_PHONE]
    .filter(Boolean)
    .join(",")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean)
    .map((e) => normalizePhone(e) ?? e.toLowerCase());
  const email = (user?.email ?? "").toLowerCase();
  const phone = phoneFromEmail(email);
  const identity = phone ?? email;
  if (user && allowed.length > 0 && !allowed.includes(identity)) {
    await supabase.auth.signOut(); // clears the session cookies on `response`
    if (path === "/login") return response;
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "?error=denied";
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return response;
}
