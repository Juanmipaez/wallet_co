import { AccountForm } from "@/components/accounts/account-form";
import { ACCOUNT_COLORS, ENGINE_FORM_DEFAULTS } from "@/lib/accounts/schemas";
import { todayInTimeZone } from "@/lib/dates";
import { getProfilePrefs } from "@/lib/db/profile";
import type { Messages } from "@/lib/i18n";

/** New-account form with the user's currency and today's date. Render inside <Suspense>. */
export async function NewAccountLoader({ messages }: { messages: Messages["accounts"] }) {
  const prefs = await getProfilePrefs();

  return (
    <AccountForm
      messages={messages}
      locale={prefs.locale}
      defaults={{
        name: "",
        type: "wallet",
        currency: prefs.baseCurrency,
        amount: "",
        openingDate: todayInTimeZone(new Date(), prefs.timezone),
        color: ACCOUNT_COLORS[0],
        engine: ENGINE_FORM_DEFAULTS,
        paysGmf: false,
      }}
    />
  );
}
