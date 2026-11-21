import { Suspense } from "react";

import { WelcomeFormLoader } from "@/components/onboarding/welcome-form-loader";
import { APP_NAME, DEFAULT_LOCALE } from "@/config/app";
import { format, getMessages } from "@/lib/i18n";

// Shown once after the first sign-in (the proxy sends new users here).
export default function WelcomePage() {
  const m = getMessages(DEFAULT_LOCALE).welcome;

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            {format(m.title, { app: APP_NAME })}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{m.subtitle}</p>
        </div>
        <Suspense fallback={<div className="h-80" aria-hidden />}>
          <WelcomeFormLoader messages={m} />
        </Suspense>
      </div>
    </main>
  );
}
