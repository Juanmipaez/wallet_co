import { ReconcileForm } from "@/components/accounts/reconcile-form";
import { BackLink } from "@/components/shell/back-link";
import { getAccount } from "@/lib/db/accounts";
import { getProfilePrefs } from "@/lib/db/profile";
import { format, type Messages } from "@/lib/i18n";

/** Reconcile page for one account (#41). Reads the session and params: render inside <Suspense>. */
export async function ReconcileLoader({
  params,
  messages,
}: {
  params: Promise<{ id: string }>;
  messages: Messages["accountDetail"];
}) {
  const { id } = await params;
  const m = messages.reconcile;
  const [account, prefs] = await Promise.all([getAccount(id), getProfilePrefs()]);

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
        <BackLink href={`/accounts/${account.id}`} label={account.name} />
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
        messages={m}
      />
    </div>
  );
}
