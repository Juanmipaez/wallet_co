import { redirect } from "next/navigation";

import { PresetAccountsForm } from "@/components/onboarding/preset-accounts-form";
import { todayInTimeZone } from "@/lib/dates";
import { listPresets } from "@/lib/db/presets";
import { getProfilePrefs } from "@/lib/db/profile";
import { getLocaleMessages } from "@/lib/i18n/server";

/**
 * The first-accounts step (#74) in the language picked on the welcome
 * screen, with the presets and the user's today. Reads the session: render
 * inside <Suspense>.
 */
export async function PresetAccountsLoader() {
  const [prefs, presets, messages] = await Promise.all([
    getProfilePrefs(),
    listPresets(),
    getLocaleMessages(),
  ]);
  // No presets to offer (see listPresets): nothing to do here.
  if (presets.length === 0) redirect("/");

  return (
    <PresetAccountsForm
      presets={presets}
      locale={prefs.locale}
      today={todayInTimeZone(new Date(), prefs.timezone)}
      messages={messages.welcomeAccounts}
      accounts={messages.accounts}
    />
  );
}
