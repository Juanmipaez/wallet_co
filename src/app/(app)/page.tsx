import { Suspense } from "react";

import { Greeting } from "@/components/home/greeting";
import { HomeOverview } from "@/components/home/home-overview";

// The dashboard (#57, SPEC §8.3).
export default function HomePage() {
  return (
    <div className="pt-6">
      {/* Both read the session, so they stream in behind their boundaries. */}
      <Suspense fallback={<div className="h-8" aria-hidden />}>
        <Greeting />
      </Suspense>
      <Suspense fallback={<div className="my-6 h-28 rounded-xl border border-border" aria-hidden />}>
        <HomeOverview />
      </Suspense>
    </div>
  );
}
