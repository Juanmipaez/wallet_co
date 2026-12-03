import { Suspense } from "react";

import { ReconcileLoader } from "@/components/accounts/reconcile-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function ReconcileAccountPage({ params }: PageProps<"/accounts/[id]/reconcile">) {
  const m = getMessages(DEFAULT_LOCALE).accountDetail;

  return (
    // params are request data: read them inside the boundary.
    <Suspense fallback={<div className="h-96" aria-hidden />}>
      <ReconcileLoader params={params} messages={m} />
    </Suspense>
  );
}
