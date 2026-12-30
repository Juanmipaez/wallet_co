import { Suspense } from "react";

import { SettingsOverview } from "@/components/settings/settings-overview";

// Placeholder: profile, currency, locale and timezone settings arrive in M4.
export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6 py-6">
      {/* Text follows the profile locale, which is request data (#72). */}
      <Suspense fallback={<div className="h-96 rounded-xl border border-border" aria-hidden />}>
        <SettingsOverview />
      </Suspense>
    </div>
  );
}
