import { Suspense } from "react";

import { NewAccountLoader } from "@/components/accounts/new-account-loader";

export default function NewAccountPage() {
  return (
    <div className="flex flex-col gap-6 py-6">
      <Suspense fallback={<div className="h-96" aria-hidden />}>
        <NewAccountLoader />
      </Suspense>
    </div>
  );
}
