import { connection } from "next/server";
import { APP_BUILD, APP_VERSION } from "@/lib/app-version";

/** The version this server runs, asked for by an open app to know an update is out. Never cached. */
export async function GET() {
  await connection();
  return Response.json(
    { version: APP_VERSION, build: APP_BUILD },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
