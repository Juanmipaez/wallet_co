import { Suspense } from "react";

import { ActivityOverview } from "@/components/transactions/activity-overview";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function ActivityPage() {
  const m = getMessages(DEFAULT_LOCALE).transactions;

  return (
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <ActivityOverview messages={m} />
    </Suspense>
  );
}
