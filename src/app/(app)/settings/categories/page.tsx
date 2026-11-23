import { Suspense } from "react";

import { CategoriesOverview } from "@/components/categories/categories-overview";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function CategoriesPage({ searchParams }: PageProps<"/settings/categories">) {
  const m = getMessages(DEFAULT_LOCALE).categories;

  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <CategoriesOverview searchParams={searchParams} messages={m} />
    </Suspense>
  );
}
