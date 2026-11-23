import { Suspense } from "react";

import { NewCategoryLoader } from "@/components/categories/new-category-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function NewCategoryPage({ searchParams }: PageProps<"/settings/categories/new">) {
  const m = getMessages(DEFAULT_LOCALE).categories;

  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <NewCategoryLoader searchParams={searchParams} messages={m} />
    </Suspense>
  );
}
