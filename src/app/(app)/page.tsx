import { Suspense } from "react";

import { Greeting } from "@/components/home/greeting";

// Placeholder home until the M3 dashboard (SPEC §8.3).
export default function HomePage() {
  return (
    <div className="py-6">
      {/* Reads the session, so it streams in behind the boundary. */}
      <Suspense fallback={<div className="h-8" aria-hidden />}>
        <Greeting />
      </Suspense>
    </div>
  );
}
