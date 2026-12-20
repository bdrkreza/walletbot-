import { NextResponse } from "next/server";
import { isDeviceKey } from "@/lib/devices";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  // The phone logging out leaves the Account page's list of signed-in phones (RLS: own rows only).
  const form = await request.formData().catch(() => null);
  const device = form?.get("device");
  if (isDeviceKey(device)) await supabase.from("devices").delete().eq("device_key", device);
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
}
