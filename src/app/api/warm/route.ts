import { NextResponse, type NextRequest } from "next/server";
import { topCategoriesData, WARM_SCREENS, type WarmScreen } from "@/app/[lang]/(app)/screen-data";
import { actionLang } from "@/lib/i18n-action";
import { createClient } from "@/lib/supabase/server";

/**
 * What the main screens are drawn from, for the screens this phone hasn't kept yet (`?s=dues,goals`),
 * asked for once after login (components/WarmScreens), so even the first visit to one opens at
 * once, as from a later visit. The same figures each page works out (app/[lang]/(app)/screen-data).
 * `&cats=1` adds the pages of this month's most spent-on categories (`category:<slug>`).
 * A route and not a Server Action: those run one at a time, and this must never hold up a save.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const owner = data?.claims?.sub;
  if (!owner) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const asked = (request.nextUrl.searchParams.get("s") ?? "").split(",");
  const names = [...new Set(asked)].filter((n): n is WarmScreen => Object.hasOwn(WARM_SCREENS, n));
  const lang = await actionLang();
  // A screen that fails is left out: it simply loads as usual when opened.
  const wantCats = request.nextUrl.searchParams.get("cats") === "1";
  const [results, cats] = await Promise.all([
    Promise.allSettled(names.map((n) => WARM_SCREENS[n](supabase, lang))),
    wantCats ? topCategoriesData(supabase, lang).catch(() => ({})) : {},
  ]);
  const screens: Record<string, object> = { ...cats };
  results.forEach((r, i) => {
    if (r.status === "fulfilled") screens[names[i]] = r.value;
  });
  return NextResponse.json({ owner, screens }, { headers: { "Cache-Control": "private, no-store" } });
}
