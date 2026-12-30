import { Suspense } from "react";

import { EditAccountLoader } from "@/components/accounts/edit-account-loader";

export default function EditAccountPage({ params }: PageProps<"/accounts/[id]/edit">) {
  return (
    <div className="flex flex-col gap-6 py-6">
      {/* params are request data: read them inside the boundary. */}
      <Suspense fallback={<div className="h-96" aria-hidden />}>
        <EditAccountLoader params={params} />
      </Suspense>
    </div>
  );
}
