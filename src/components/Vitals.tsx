"use client";

import { SpeedInsights } from "@vercel/speed-insights/next";

/**
 * How fast the app really is on users' phones (Vercel Speed Insights: load, first paint, response
 * to a tap), per screen. Only the screen's address is sent, never what follows "?": a search's
 * words (/search?q=…) stay on the phone.
 */
export default function Vitals() {
  return <SpeedInsights beforeSend={(event) => ({ ...event, url: event.url.split("?")[0] })} />;
}
