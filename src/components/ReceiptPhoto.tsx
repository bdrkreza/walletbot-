"use client";

import { Camera, Trash2 } from "lucide-react";
import { useStableRouter } from "@/lib/stable-router";
import { useRef, useState } from "react";
import { useAppUI } from "@/components/AppUI";
import { useT } from "@/components/LangProvider";
import { haptic } from "@/lib/haptic";
import { shrinkPhoto } from "@/lib/image";

/**
 * The receipt's photo, kept with an entry: shown when there is one, with a button to take or
 * choose one (a new photo replaces the old) and one to remove it. The photo is shrunk on the
 * phone before it is sent, so it costs little data.
 */
export default function ReceiptPhoto({ id, url }: { id: string; url: string | null }) {
  const t = useT();
  const router = useStableRouter();
  const { toast, confirm } = useAppUI();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function send(method: "POST" | "DELETE", data?: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/receipt-photo", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, data }) });
      if (!res.ok) throw new Error(String(res.status));
      haptic(method === "POST" ? "success" : "delete");
      toast(method === "POST" ? t("রসিদের ছবি রাখা হয়েছে", "Receipt photo kept") : t("রসিদের ছবি মুছে ফেলা হয়েছে", "Receipt photo removed"));
      router.refresh();
    } catch {
      haptic("error");
      toast(t("ছবিটা রাখা গেল না। নেট সংযোগ দেখে আবার চেষ্টা করুন।", "Couldn't keep the photo. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label={t("রসিদের ছবি", "Receipt photo")} className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">{t("রসিদের ছবি", "Receipt photo")}</h2>
      {url && (
        // The address is signed and short-lived, so the image optimiser has nothing to cache.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={t("এই এন্ট্রির রসিদ", "This entry's receipt")} className="max-h-96 w-full rounded-2xl border border-line bg-card object-contain" />
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            await send("POST", (await shrinkPhoto(file)).data);
          } catch {
            toast(t("ছবিটা পড়া গেল না।", "Couldn't read that photo."));
          }
        }}
      />
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full border border-line bg-card font-semibold disabled:opacity-60">
          <Camera className="h-4 w-4" aria-hidden="true" />
          {busy ? t("রাখা হচ্ছে…", "Keeping…") : url ? t("ছবি বদলান", "Replace photo") : t("রসিদের ছবি রাখুন", "Keep a receipt photo")}
        </button>
        {url && (
          <button
            type="button"
            disabled={busy}
            aria-label={t("রসিদের ছবি মুছুন", "Remove the receipt photo")}
            onClick={() =>
              confirm({
                title: t("রসিদের ছবি মুছবেন?", "Remove the receipt photo?"),
                message: t("এন্ট্রি থাকবে, শুধু ছবিটা মুছে যাবে।", "The entry stays; only the photo goes."),
                confirmLabel: t("হ্যাঁ, মুছুন", "Yes, remove"),
                onConfirm: () => send("DELETE"),
              })
            }
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-line bg-card text-rose-600 disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </section>
  );
}
