import { Suspense } from "react";

import { ActivityOverview } from "@/components/transactions/activity-overview";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function ActivityPage({ searchParams }: PageProps<"/activity">) {
  const m = getMessages(DEFAULT_LOCALE).transactions;

  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <ActivityOverview searchParams={searchParams} messages={m} />
    </Suspense>
  );
}
