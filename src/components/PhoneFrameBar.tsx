"use client";

import { BatteryCharging, Wifi } from "lucide-react";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { AI_PATHS } from "./HeaderBar";

const subscribe = (cb: () => void) => {
  const t = setInterval(cb, 15_000);
  return () => clearInterval(t);
};
const clock = () =>
  new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" });

/** Phone status bar shown only on wide screens, where the app sits in a phone frame. */
export default function PhoneFrameBar() {
  const time = useSyncExternalStore(subscribe, clock, () => "");
  const ai = AI_PATHS.includes(usePathname());
  return (
    <div
      aria-hidden="true"
      className={`hidden shrink-0 select-none items-center justify-between px-7 pb-1 pt-2.5 text-[11px] font-bold text-slate-800 sm:flex ${ai ? "bg-ai" : "bg-white"}`}
    >
      <span className="font-num w-10">{time}</span>
      <div className="h-4 w-20 rounded-full bg-slate-900" />
      <div className="flex w-10 items-center justify-end gap-1.5">
        <Wifi className="h-3.5 w-3.5" />
        <BatteryCharging className="h-4 w-4 text-emerald-600" />
      </div>
    </div>
  );
}
