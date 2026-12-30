import { Suspense } from "react";

import { CategoriesOverview } from "@/components/categories/categories-overview";

export default function CategoriesPage({ searchParams }: PageProps<"/settings/categories">) {
  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <CategoriesOverview searchParams={searchParams} />
    </Suspense>
  );
}
