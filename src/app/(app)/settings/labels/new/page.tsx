import { Suspense } from "react";

import { NewLabelLoader } from "@/components/labels/new-label-loader";

export default function NewLabelPage() {
  return (
    // Text follows the profile locale, which is request data (#72).
    <Suspense fallback={<div className="my-6 h-96" aria-hidden />}>
      <NewLabelLoader />
    </Suspense>
  );
}
