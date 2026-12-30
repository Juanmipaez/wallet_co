import { Suspense } from "react";

import { LabelsOverview } from "@/components/labels/labels-overview";

export default function LabelsPage() {
  return (
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <LabelsOverview />
    </Suspense>
  );
}
