import { HashIcon, ShieldCheckIcon, TagsIcon } from "lucide-react";

import { AccountSection } from "@/components/settings/account-section";
import { DeleteAccountSection } from "@/components/settings/delete-account-section";
import { LanguageSection } from "@/components/settings/language-section";
import { SettingsLink } from "@/components/settings/settings-link";
import { PRIVACY_PATH } from "@/lib/auth/routes";
import { getLocale, getLocaleMessages } from "@/lib/i18n/server";

/** The Settings screen in the user's language. Reads the session: render inside <Suspense>. */
export async function SettingsOverview() {
  // Both read the same cached profile: one query.
  const [locale, messages] = await Promise.all([getLocale(), getLocaleMessages()]);
  const m = messages.settings;

  return (
    <>
      <div className="flex flex-col gap-2">
        <SettingsLink
          href="/settings/categories"
          icon={TagsIcon}
          title={m.categories}
          hint={m.categoriesHint}
        />
        <SettingsLink href="/settings/labels" icon={HashIcon} title={m.labels} hint={m.labelsHint} />
      </div>
      <LanguageSection messages={m.language} names={messages.languages} locale={locale} />
      <AccountSection messages={m} />
      <SettingsLink href={PRIVACY_PATH} icon={ShieldCheckIcon} title={m.legal} hint={m.legalHint} />
      <DeleteAccountSection messages={m.deleteAccount} />
    </>
  );
}
