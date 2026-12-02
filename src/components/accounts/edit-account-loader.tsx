import { AccountForm } from "@/components/accounts/account-form";
import { ArchiveAccountButton } from "@/components/accounts/archive-account-button";
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCIES } from "@/config/app";
import { ACCOUNT_COLORS, engineFormValues } from "@/lib/accounts/schemas";
import { getAccount } from "@/lib/db/accounts";
import { getProfilePrefs } from "@/lib/db/profile";
import { openingBalanceToInput } from "@/lib/finance/accounts";
import { formatAmountInput } from "@/lib/finance/money";
import type { Messages } from "@/lib/i18n";

/** Edit form for one account, plus archive/restore. Render inside <Suspense>. */
export async function EditAccountLoader({
  params,
  messages,
}: {
  params: Promise<{ id: string }>;
  messages: Messages["accounts"];
}) {
  const { id } = await params;
  const [account, prefs] = await Promise.all([getAccount(id), getProfilePrefs()]);

  if (!account) {
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">
        {messages.form.errors.notFound}
      </p>
    );
  }

  return (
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
          color: ACCOUNT_COLORS.find((color) => color === account.color) ?? ACCOUNT_COLORS[0],
          engine: engineFormValues(account.type, account.engineSettings, account.currency),
          paysGmf: !account.gmfExempt,
        }}
      />
      <ArchiveAccountButton
        accountId={account.id}
        archived={account.archived}
        messages={messages.form}
      />
    </div>
  );
}
