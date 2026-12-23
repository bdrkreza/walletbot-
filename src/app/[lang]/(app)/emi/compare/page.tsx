import PageTransition from "@/components/PageTransition";
import LoanCompareClient from "./LoanCompareClient";

/**
 * Nothing to load: the offers are worked out on the phone as they are typed (lib/loan), so the
 * screen is drawn at once, without a loading shape.
 */
export default function LoanComparePage() {
  return (
    <PageTransition>
      <LoanCompareClient />
    </PageTransition>
  );
}
