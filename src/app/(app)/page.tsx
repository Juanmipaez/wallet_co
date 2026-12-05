import { Suspense } from "react";

import { Greeting } from "@/components/home/greeting";
import { HomeOverview } from "@/components/home/home-overview";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

// The dashboard (#57, SPEC §8.3).
export default function HomePage() {
  const m = getMessages(DEFAULT_LOCALE);

  return (
    <div className="pt-6">
      {/* Both read the session, so they stream in behind their boundaries. */}
      <Suspense fallback={<div className="h-8" aria-hidden />}>
        <Greeting />
      </Suspense>
      <Suspense fallback={<div className="my-6 h-28 rounded-xl border border-border" aria-hidden />}>
        <HomeOverview messages={m} />
      </Suspense>
    </div>
  );
}
