import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LANG, isLang, LANG_COOKIE, type Lang } from "@/lib/i18n";
import { normalizePhone, phoneFromEmail } from "@/lib/phone";

// /api/cron checks its own secret (CRON_SECRET), since Vercel Cron has no session.
const PUBLIC_PATHS = ["/login", "/auth", "/api/cron/"];

/** Route handlers live outside app/[lang]; everything else is a page in one of the languages. */
const NOT_PAGES = ["/api/", "/auth/"];

/** The page in the user's language: /budget is served by /bn/budget or /en/budget, same URL. */
function pageResponse(request: NextRequest, lang: Lang) {
  const path = request.nextUrl.pathname;
  if (NOT_PAGES.some((p) => path.startsWith(p))) return NextResponse.next({ request });
  const url = request.nextUrl.clone();
  url.pathname = `/${lang}${path === "/" ? "" : path}`;
  return NextResponse.rewrite(url, { request });
}

export async function updateSession(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // A link with the language in it (/en/budget): remember the language, then drop it from the URL.
  const prefix = path.split("/")[1];
  if (isLang(prefix)) {
    const url = request.nextUrl.clone();
    url.pathname = path.slice(prefix.length + 1) || "/";
    const redirect = NextResponse.redirect(url);
    redirect.cookies.set(LANG_COOKIE, prefix, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    return redirect;
  }

  const cookieLang = request.cookies.get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(cookieLang) ? cookieLang : DEFAULT_LANG;

  let response = pageResponse(request, lang);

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
          response = pageResponse(request, lang);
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
