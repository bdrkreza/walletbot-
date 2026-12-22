import PageTransition from "@/components/PageTransition";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getT } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { getDebt } from "@/lib/queries";
import EditDebtForm from "./EditDebtForm";

type Params = Promise<{ id?: string }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function EditDebtPage({ searchParams }: { searchParams: Params }) {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="debt-form" />}>
        <EditDebt searchParams={searchParams} />
      </Suspense>
    </PageTransition>
  );
}

async function EditDebt({ searchParams }: { searchParams: Params }) {
  const { id } = await searchParams;
  if (!id || !UUID.test(id)) notFound();

  const supabase = await createClient();
  const debt = await getDebt(supabase, id);
  if (!debt) notFound();
  const t = await getT();

  return (
    <main className="flex flex-col gap-5 px-5 py-5">
      <h1 className="text-2xl font-bold">{t("ধার এডিট", "Edit due")}</h1>
      {/* Keyed by the due: Next keeps visited pages alive, so the form must start over for another due. */}
      <EditDebtForm
        key={debt.id}
        debt={{
          id: debt.id,
          direction: debt.direction,
          person: debt.person,
          amount: debt.amount,
          note: debt.note ?? "",
          date: debt.occurred_on,
          dueOn: debt.due_on ?? "",
          wallet: debt.wallet ?? "",
        }}
      />
    </main>
  );
}
