import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { categoriesData } from "../screen-data";
import CategoriesClient from "./CategoriesClient";

export default function CategoriesPage() {
  return (
    <PageTransition>
      <Suspense fallback={<PageSkeleton variant="categories" />}>
        <CategoriesClient data={figures()} />
      </Suspense>
    </PageTransition>
  );
}

/** The screen's figures, handed over unawaited: the screen draws what it kept until they come. */
async function figures() {
  const supabase = await createClient();
  return categoriesData(supabase);
}
