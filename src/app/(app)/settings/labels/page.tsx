import { Suspense } from "react";

import { LabelsOverview } from "@/components/labels/labels-overview";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

export default function LabelsPage() {
  const m = getMessages(DEFAULT_LOCALE).labels;

  return (
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <LabelsOverview messages={m} />
    </Suspense>
  );
}
