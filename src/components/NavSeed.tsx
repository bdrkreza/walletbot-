"use client";

import { useEffect } from "react";
import type { NavLayout } from "@/lib/nav-layout";
import { takeServerNav } from "@/lib/nav-sync";

/** Hands the account's bottom bar to this phone (see lib/nav-sync.ts). Draws nothing. */
export default function NavSeed({ layout, at }: { layout: NavLayout | null; at: number }) {
  const key = `${at}`;
  useEffect(() => {
    takeServerNav(layout, at);
    // Only a newer save matters; the same one again (a refresh after any save) changes nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
