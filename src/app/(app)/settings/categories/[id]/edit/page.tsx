import { Suspense } from "react";

import { EditCategoryLoader } from "@/components/categories/edit-category-loader";

export default function EditCategoryPage({ params }: PageProps<"/settings/categories/[id]/edit">) {
  return (
    // params are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <EditCategoryLoader params={params} />
    </Suspense>
  );
}
