import { Suspense } from "react";

import { PresetAccountsLoader } from "@/components/onboarding/preset-accounts-loader";

// Optional step right after the welcome screen (#74): first accounts from
// bank presets. The user is onboarded already, so skipping it just goes home.
export default function WelcomeAccountsPage() {
  return (
    <main className="flex flex-1 flex-col items-center px-4 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
      <div className="w-full max-w-sm">
        {/* Text follows the profile's language (ADR 0015): request data, so
            the fallback has no text. */}
        <Suspense fallback={<div className="h-[30rem]" aria-hidden />}>
          <PresetAccountsLoader />
        </Suspense>
      </div>
    </main>
  );
}
