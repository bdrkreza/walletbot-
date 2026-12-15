"use client";

import { deleteTx } from "@/app/[lang]/(app)/entry-actions";
import { useAppUI } from "./AppUI";
import { useT } from "./LangProvider";

/**
 * Deletes an entry after asking first, the same everywhere a list offers it (the row's menu, a
 * push to the left): a slip of the thumb loses nothing.
 */
export function useDeleteEntry() {
  const { confirm, toast } = useAppUI();
  const t = useT();
  return (id: string) =>
    confirm({
      title: t("মুছে ফেলবেন?", "Delete this?"),
      message: t("আপনি কি নিশ্চিতভাবে এটি মুছতে চান?", "Are you sure you want to delete this?"),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => {
        const res = await deleteTx(id);
        toast(res.message);
      },
    });
}
