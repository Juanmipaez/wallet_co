import { Suspense } from "react";

import { AccountSection } from "@/components/settings/account-section";
import { CategoriesLink } from "@/components/settings/categories-link";
import { DEFAULT_LOCALE } from "@/config/app";
import { getMessages } from "@/lib/i18n";

// Placeholder: profile, currency, locale and timezone settings arrive in M4.
export default function SettingsPage() {
  const m = getMessages(DEFAULT_LOCALE).settings;

  return (
    <div className="flex flex-col gap-6 py-6">
      <CategoriesLink messages={m} />
      <Suspense fallback={<div className="h-28 rounded-xl border border-border" aria-hidden />}>
        <AccountSection messages={m} />
      </Suspense>
    </div>
  );
}
