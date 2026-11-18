import { Suspense } from "react";

import { Greeting } from "@/components/home/greeting";

// Placeholder home until the app shell lands (issue #6).
export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
      {/* Reads the session, so it streams in behind the boundary. */}
      <Suspense fallback={<div className="h-28" aria-hidden />}>
        <Greeting />
      </Suspense>
    </main>
  );
}
