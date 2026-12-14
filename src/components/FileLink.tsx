"use client";

import { useState, type ReactNode } from "react";
import { haptic } from "@/lib/haptic";
import { canShareFiles, shareDownload } from "@/lib/share";
import { useAppUI } from "./AppUI";
import { useT } from "./LangProvider";

/**
 * A link to a file the app makes (a CSV of entries). On a phone it opens Android's share sheet
 * with the file, to send it on WhatsApp or Gmail or keep it in Drive, rather than leaving it in
 * Downloads. On a computer, or a phone that can't share files, it is the ordinary download it
 * always was.
 */
export default function FileLink({
  href,
  name,
  className,
  children,
}: {
  href: string;
  /** The file's name if the server doesn't give one. */
  name: string;
  className?: string;
  children: ReactNode;
}) {
  const t = useT();
  const { toast } = useAppUI();
  const [busy, setBusy] = useState(false);
  return (
    <a
      href={href}
      download
      aria-busy={busy || undefined}
      onClick={async (e) => {
        if (busy || !canShareFiles()) return;
        e.preventDefault();
        setBusy(true);
        const result = await shareDownload(href, name, "My Wallet");
        setBusy(false);
        if (result === "failed") {
          haptic("error");
          toast(t("ফাইলটি আনা যায়নি। নেট সংযোগ দেখে আবার চেষ্টা করুন।", "Couldn't get the file. Check your connection and try again."));
        } else if (result === "downloaded") {
          toast(t("ফাইলটি ডাউনলোডে রাখা হলো", "The file was saved to Downloads"));
        }
      }}
      className={`${className ?? ""} ${busy ? "opacity-60" : ""}`}
    >
      {children}
    </a>
  );
}
