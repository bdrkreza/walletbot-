import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * A client with the service role: it gets past row-level security, so it is only for server code
 * that has already checked who may do what. Null when the key isn't set.
 */
export function createAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
