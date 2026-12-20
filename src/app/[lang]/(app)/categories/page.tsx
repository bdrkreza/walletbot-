import PageTransition from "@/components/PageTransition";
import { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { categoriesData } from "../screen-data";
import CategoriesClient, { CategoriesRecall } from "./CategoriesClient";

export default function CategoriesPage() {
  return (
    <PageTransition>
      <Suspense fallback={
          <CategoriesRecall>
            <PageSkeleton variant="categories" />
          </CategoriesRecall>
        }>
        <Categories />
      </Suspense>
    </PageTransition>
  );
}

async function Categories() {
  const supabase = await createClient();
  return <CategoriesClient {...await categoriesData(supabase)} />;
}
