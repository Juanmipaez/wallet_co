import { Suspense } from "react";

import { EditLabelLoader } from "@/components/labels/edit-label-loader";

export default function EditLabelPage({ params }: PageProps<"/settings/labels/[id]/edit">) {
  return (
    // params are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <EditLabelLoader params={params} />
    </Suspense>
  );
}
