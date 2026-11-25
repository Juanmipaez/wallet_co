import { Suspense } from "react";

import { EditLabelLoader } from "@/components/labels/edit-label-loader";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function EditLabelPage({ params }: PageProps<"/settings/labels/[id]/edit">) {
  const m = getMessages(DEFAULT_LOCALE).labels;

  return (
    // params are request data: read them inside the boundary.
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <EditLabelLoader params={params} messages={m} />
    </Suspense>
  );
}
