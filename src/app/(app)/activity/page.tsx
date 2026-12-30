import { Suspense } from "react";

import { ActivityOverview } from "@/components/transactions/activity-overview";

export default function ActivityPage({ searchParams }: PageProps<"/activity">) {
  return (
    // searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <ActivityOverview searchParams={searchParams} />
    </Suspense>
  );
}
