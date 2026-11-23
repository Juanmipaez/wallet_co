import { Suspense } from "react";

import { EditCategoryLoader } from "@/components/categories/edit-category-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function EditCategoryPage({ params }: PageProps<"/settings/categories/[id]/edit">) {
  const m = getMessages(DEFAULT_LOCALE).categories;

  return (
    // params are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <EditCategoryLoader params={params} messages={m} />
    </Suspense>
  );
}
