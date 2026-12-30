import { ReconcileForm } from "@/components/accounts/reconcile-form";
import { BackLink } from "@/components/shell/back-link";
import { reconcileReturnPath } from "@/lib/accounts/reconcile-due";
import { FROM_HOME } from "@/lib/budget/month-param";
import { getAccount } from "@/lib/db/accounts";
import { getProfilePrefs } from "@/lib/db/profile";
import { format } from "@/lib/i18n";
import { getLocaleMessages } from "@/lib/i18n/server";

/**
 * Reconcile page for one account (#41). With `?from=home` (#63) its back
 * link, Cancel and saving go back to Home. Reads the session and params:
 * render inside <Suspense>.
 */
export async function ReconcileLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, { from }] = await Promise.all([params, searchParams]);
  // Opened from Home (#63): go back there, not to the account.
  const fromHome = from === FROM_HOME;
  const [account, prefs] = await Promise.all([getAccount(id), getProfilePrefs()]);
  const messages = (await getLocaleMessages()).accountDetail;
  const m = messages.reconcile;

  if (!account || account.archived) {
    return (
      <div className="flex flex-col gap-6 py-6">
        <BackLink href={account ? `/accounts/${account.id}` : "/accounts"} label={messages.back} />
        <p className="py-16 text-center text-sm text-muted-foreground">
          {account ? m.errors.archived : m.errors.notFound}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 py-6">
      <div className="flex flex-col gap-1">
        <BackLink href={reconcileReturnPath(account.id, from)} label={fromHome ? m.backHome : account.name} />
        <h2 className="font-heading text-xl font-semibold tracking-tight">
          {format(m.title, { account: account.name })}
        </h2>
        <p className="text-sm text-muted-foreground">{m.intro}</p>
      </div>
      <ReconcileForm
        accountId={account.id}
        type={account.type}
        currency={account.currency}
        appBalance={account.balance.toString()}
        locale={prefs.locale}
        fromHome={fromHome}
        messages={m}
      />
    </div>
  );
}
