import { Suspense } from "react";

import { NewCategoryLoader } from "@/components/categories/new-category-loader";

export default function NewCategoryPage({ searchParams }: PageProps<"/settings/categories/new">) {
  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <NewCategoryLoader searchParams={searchParams} />
    </Suspense>
  );
}
