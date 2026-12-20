"use client";

import { CloudOff } from "lucide-react";
import type { QueuedItem } from "@/lib/offline-queue";
import { useIsOffline } from "@/lib/use-offline";
import { useT } from "./LangProvider";

/**
 * Marks a row that waits on this phone to be sent (components/use-pending-rows), on every list of
 * entries alike. Not one made with a connection and being saved this moment (`live`): that one
 * looks saved already, unless the connection goes.
 */
export default function WaitingBadge({ item }: { item?: QueuedItem }) {
  const t = useT();
  const offline = useIsOffline();
  if (item?.live && !offline) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-amber-800">
      <CloudOff className="h-3 w-3" aria-hidden="true" />
      {t("অপেক্ষায়", "Waiting")}
    </span>
  );
}
