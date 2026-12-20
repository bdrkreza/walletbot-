"use client";

import { deleteTx } from "@/app/[lang]/(app)/entry-actions";
import { catOf } from "@/lib/category-stats";
import { haptic } from "@/lib/haptic";
import { keepChange } from "@/lib/offline-queue";
import type { TxRow } from "@/lib/queries";
import { useIsOffline } from "@/lib/use-offline";
import { useAppUI } from "./AppUI";
import { useT } from "./LangProvider";

/**
 * Deletes an entry after asking first, the same everywhere a list offers it (the row's menu, a
 * push to the left): a slip of the thumb loses nothing. Without a connection the delete waits and
 * is made once back online, unless the entry was changed elsewhere since (then it stays, and the
 * app says so).
 */
export function useDeleteEntry() {
  const { confirm, toast } = useAppUI();
  const t = useT();
  const offline = useIsOffline();
  return (row: TxRow) => {
    const keep = () => {
      void keepChange(
        {
          kind: "delete",
          input: { id: row.id, kind: row.kind, amount: row.amount, category: catOf(row), note: row.note ?? "", date: row.occurred_on, wallet: row.wallet },
        },
        row.updated_at!,
      );
      haptic("delete");
      toast(t("মোছা রাখা হলো, নেট এলে মুছে যাবে", "Delete kept; it happens when you're back online"));
    };
    confirm({
      title: t("মুছে ফেলবেন?", "Delete this?"),
      message: t("আপনি কি নিশ্চিতভাবে এটি মুছতে চান?", "Are you sure you want to delete this?"),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => {
        if (offline) {
          if (row.updated_at) return keep();
          toast(t("মুছতে নেট লাগবে। নেট এলে আবার চেষ্টা করুন।", "Deleting needs a connection. Please try again when you're back online."));
          return;
        }
        // Online too it goes through the queue: the row leaves the list at once, and the server
        // deletes it a moment later (components/OfflineSync), unless it was changed elsewhere.
        if (row.updated_at) {
          void keepChange(
            {
              kind: "delete",
              input: { id: row.id, kind: row.kind, amount: row.amount, category: catOf(row), note: row.note ?? "", date: row.occurred_on, wallet: row.wallet },
            },
            row.updated_at,
            true,
          );
          haptic("delete");
          toast(t("হিসাব মুছে ফেলা হয়েছে", "Deleted"));
          return;
        }
        try {
          const res = await deleteTx(row.id);
          toast(res.message);
        } catch {
          // No answer: the delete waits, as it would offline.
          if (row.updated_at) keep();
          else toast(t("নেট সংযোগ নেই। আবার চেষ্টা করুন।", "No connection. Please try again."));
        }
      },
    });
  };
}
