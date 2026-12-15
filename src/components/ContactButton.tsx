"use client";

import { BookUser, UserPlus } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useT } from "./LangProvider";

type ContactsManager = { select: (props: string[], opts?: { multiple?: boolean }) => Promise<{ name?: string[] }[]> };
const manager = () => (navigator as Navigator & { contacts?: ContactsManager }).contacts;
const noop = () => () => {};

/**
 * Picks names from the phone's contacts (Chrome on Android) instead of typing them: only the
 * names are asked for, and only the ones the person ticks reach the app; nothing else of the
 * contact list is read or kept. Where the phone can't (iPhone, computers) there is no button,
 * and typing works as before.
 */
export default function ContactButton({
  onPick,
  multiple = false,
  className = "",
  add = false,
}: {
  /** The names chosen, trimmed, at most 60 characters each; not called when none are. */
  onPick: (names: string[]) => void;
  multiple?: boolean;
  className?: string;
  /** Draw a person with a plus, for a button that sits inside the name's own box. */
  add?: boolean;
}) {
  const t = useT();
  const supported = useSyncExternalStore(noop, () => !!manager() && "ContactsManager" in window, () => false);
  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        let picked: { name?: string[] }[] = [];
        try {
          picked = (await manager()?.select(["name"], { multiple })) ?? [];
        } catch {
          return; // Closed, or not allowed: the field stays as it was.
        }
        const names = picked.map((c) => (c.name?.[0] ?? "").trim().replace(/\s+/g, " ").slice(0, 60)).filter(Boolean);
        if (names.length) onPick(names);
      }}
      aria-label={multiple ? t("কন্টাক্ট থেকে নাম বাছুন", "Pick names from contacts") : t("কন্টাক্ট থেকে নাম বাছুন", "Pick a name from contacts")}
      className={`flex shrink-0 items-center justify-center rounded-xl text-emerald-700 transition hover:bg-emerald-50 ${className}`}
    >
      {add ? <UserPlus className="h-4.5 w-4.5" aria-hidden="true" /> : <BookUser className="h-4.5 w-4.5" aria-hidden="true" />}
    </button>
  );
}
