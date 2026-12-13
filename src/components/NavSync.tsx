import { parseNavLayout } from "@/lib/nav-layout";
import { createClient } from "@/lib/supabase/server";
import NavSeed from "./NavSeed";

/** Reads the bottom bar saved to the account. Before the migration has run, there is none to read. */
export default async function NavSync() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("user_settings").select("nav_layout").maybeSingle();
  if (error) return <NavSeed layout={null} at={0} />;
  const saved = data?.nav_layout as { at?: unknown } | null | undefined;
  const at = typeof saved?.at === "number" && Number.isFinite(saved.at) ? saved.at : 0;
  return <NavSeed layout={at ? parseNavLayout(saved) : null} at={at} />;
}
