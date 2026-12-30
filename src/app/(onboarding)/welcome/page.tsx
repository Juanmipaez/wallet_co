import { Suspense } from "react";

import { WelcomeFormLoader } from "@/components/onboarding/welcome-form-loader";

// Shown once after the first sign-in (the proxy sends new users here).
export default function WelcomePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
      <div className="w-full max-w-sm">
        {/* All text, the heading included, follows the language picked on
            this screen (#73), which starts from the browser's: request data,
            so the fallback has no text (ADR 0015). */}
        <Suspense fallback={<div className="h-[30rem]" aria-hidden />}>
          <WelcomeFormLoader />
        </Suspense>
      </div>
    </main>
  );
}
