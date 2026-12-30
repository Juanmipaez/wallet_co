import { HashIcon, ShieldCheckIcon, TagsIcon } from "lucide-react";
import { Suspense } from "react";

import { AccountSection } from "@/components/settings/account-section";
import { DeleteAccountSection } from "@/components/settings/delete-account-section";
import { SettingsLink } from "@/components/settings/settings-link";
import { DEFAULT_LOCALE } from "@/config/app";
import { PRIVACY_PATH } from "@/lib/auth/routes";
import { getMessages } from "@/lib/i18n";

// Placeholder: profile, currency, locale and timezone settings arrive in M4.
export default function SettingsPage() {
  const m = getMessages(DEFAULT_LOCALE).settings;

  return (
    <div className="flex flex-col gap-6 py-6">
      <div className="flex flex-col gap-2">
        <SettingsLink
          href="/settings/categories"
          icon={TagsIcon}
          title={m.categories}
          hint={m.categoriesHint}
        />
        <SettingsLink href="/settings/labels" icon={HashIcon} title={m.labels} hint={m.labelsHint} />
      </div>
      <Suspense fallback={<div className="h-28 rounded-xl border border-border" aria-hidden />}>
        <AccountSection messages={m} />
      </Suspense>
      <SettingsLink href={PRIVACY_PATH} icon={ShieldCheckIcon} title={m.legal} hint={m.legalHint} />
      <DeleteAccountSection messages={m.deleteAccount} />
    </div>
  );
}
