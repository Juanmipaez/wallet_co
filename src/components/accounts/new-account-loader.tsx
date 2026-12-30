import { AccountForm } from "@/components/accounts/account-form";
import { ACCOUNT_COLORS, ENGINE_FORM_DEFAULTS } from "@/lib/accounts/schemas";
import { todayInTimeZone } from "@/lib/dates";
import { listPresets } from "@/lib/db/presets";
import { getProfilePrefs } from "@/lib/db/profile";
import { getLocaleMessages } from "@/lib/i18n/server";

/**
 * Title and new-account form with the user's currency, today's date and the
 * institution presets (#74). Render inside <Suspense>.
 */
export async function NewAccountLoader() {
  const [prefs, presets] = await Promise.all([getProfilePrefs(), listPresets()]);
  const messages = (await getLocaleMessages()).accounts;

  return (
    <>
      <h2 className="font-heading text-xl font-semibold tracking-tight">{messages.form.newTitle}</h2>
      <AccountForm
        messages={messages}
        locale={prefs.locale}
        presets={presets}
        defaults={{
          name: "",
          type: "wallet",
          currency: prefs.baseCurrency,
          amount: "",
          openingDate: todayInTimeZone(new Date(), prefs.timezone),
          color: ACCOUNT_COLORS[0],
          engine: ENGINE_FORM_DEFAULTS,
          paysGmf: false,
          presetCode: null,
        }}
      />
    </>
  );
}
