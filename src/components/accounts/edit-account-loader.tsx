import { AccountForm } from "@/components/accounts/account-form";
import { ArchiveAccountButton } from "@/components/accounts/archive-account-button";
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCIES } from "@/config/app";
import { ACCOUNT_COLORS, engineFormValues } from "@/lib/accounts/schemas";
import { getAccount } from "@/lib/db/accounts";
import { getProfilePrefs } from "@/lib/db/profile";
import { openingBalanceToInput } from "@/lib/finance/accounts";
import { formatAmountInput } from "@/lib/finance/money";
import { getLocaleMessages } from "@/lib/i18n/server";

/** Title, edit form for one account, plus archive/restore. Render inside <Suspense>. */
export async function EditAccountLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [account, prefs] = await Promise.all([getAccount(id), getProfilePrefs()]);
  const messages = (await getLocaleMessages()).accounts;

  if (!account) {
    return (
      <>
        <h2 className="font-heading text-xl font-semibold tracking-tight">{messages.form.editTitle}</h2>
        <p className="py-16 text-center text-sm text-muted-foreground">
          {messages.form.errors.notFound}
        </p>
      </>
    );
  }

  return (
    <>
      <h2 className="font-heading text-xl font-semibold tracking-tight">{messages.form.editTitle}</h2>
      <div className="flex flex-col gap-10">
        <AccountForm
          messages={messages}
          locale={prefs.locale}
          accountId={account.id}
          defaults={{
            name: account.name,
            type: account.type,
            currency:
              SUPPORTED_CURRENCIES.find((code) => code === account.currency) ?? DEFAULT_CURRENCY,
            amount: formatAmountInput(
              openingBalanceToInput(account.type, account.openingBalance),
              account.currency,
            ),
            openingDate: account.openingDate,
            // A preset's color (#74) isn't a swatch: the form offers it as one.
            color: account.color ?? ACCOUNT_COLORS[0],
            engine: engineFormValues(account.type, account.engineSettings, account.currency),
            paysGmf: !account.gmfExempt,
            // Editing never changes which preset the account started from.
            presetCode: null,
          }}
        />
        <ArchiveAccountButton
          accountId={account.id}
          archived={account.archived}
          messages={messages.form}
        />
      </div>
    </>
  );
}
