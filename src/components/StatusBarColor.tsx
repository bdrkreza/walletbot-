"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { paintStatusBar } from "@/lib/status-bar";

/** Gives the phone's status bar the colour of each screen's top as screens change (lib/status-bar). */
export default function StatusBarColor() {
  const pathname = usePathname();
  useEffect(() => {
    paintStatusBar();
  }, [pathname]);
  return null;
}
