import { Suspense } from "react";

import { ReconcileLoader } from "@/components/accounts/reconcile-loader";

export default function ReconcileAccountPage({ params, searchParams }: PageProps<"/accounts/[id]/reconcile">) {
  return (
    // params and searchParams are request data: read them inside the boundary.
    <Suspense fallback={<div className="h-96" aria-hidden />}>
      <ReconcileLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}
