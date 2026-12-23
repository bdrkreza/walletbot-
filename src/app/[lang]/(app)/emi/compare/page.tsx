import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { getLang } from "@/lib/i18n-server";
import LoanCompareClient from "./LoanCompareClient";

export default function LoanComparePage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="loan" />}>
        <LoanCompare />
      </Suspense>
    </PageTransition>
  );
}

/** Nothing to load: the offers are worked out on the phone as they are typed (lib/loan). */
async function LoanCompare() {
  return <LoanCompareClient lang={await getLang()} />;
}
