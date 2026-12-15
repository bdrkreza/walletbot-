import PageTransition from "@/components/PageTransition";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getT } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { getTransaction } from "@/lib/queries";
import ReceiptPhoto from "@/components/ReceiptPhoto";
import EditForm from "./EditForm";

type Params = Promise<{ id?: string }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function EditEntryPage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="form" />}>
        <EditEntry searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function EditEntry({ searchParams }: { searchParams: Params }) {
  const { id } = await searchParams;
  if (!id || !UUID.test(id)) notFound();

  const supabase = await createClient();
  const tx = await getTransaction(supabase, id);
  if (!tx) notFound();
  const t = await getT();
  // The receipt's photo, if one is kept: read apart from the entry, so the page still opens
  // before that migration has run (then there is simply no photo and no button for one).
  const receipt = await supabase.from("transactions").select("receipt_path").eq("id", id).maybeSingle();
  const path = (receipt.data as { receipt_path?: string | null } | null)?.receipt_path ?? null;
  const photo = path ? ((await supabase.storage.from("receipts").createSignedUrl(path, 60 * 60)).data?.signedUrl ?? null) : null;

  return (
    <main className="flex flex-col gap-5 px-5 py-5">
      <h1 className="text-2xl font-bold">{t("এন্ট্রি এডিট", "Edit entry")}</h1>
      {/* Keyed by the entry: Next keeps visited pages alive, so the form must start over for another entry. */}
      <EditForm
        key={tx.id}
        tx={{
          id: tx.id,
          kind: tx.kind,
          amount: tx.amount,
          note: tx.note ?? "",
          date: tx.occurred_on,
          category: tx.category?.name ?? (tx.kind === "income" ? "অন্যান্য আয়" : "অন্যান্য"),
        }}
      />
      {!receipt.error && <ReceiptPhoto key={`photo:${tx.id}`} id={tx.id} url={photo} />}
    </main>
  );
}
