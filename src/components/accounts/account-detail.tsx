import { PencilIcon, PlusIcon } from "lucide-react";
import Link from "next/link";

import { AccountTypeIcon } from "@/components/accounts/account-type-icon";
import { BackLink } from "@/components/shell/back-link";
import { TransactionDayList } from "@/components/transactions/transaction-day-list";
import { buttonVariants } from "@/components/ui/button";
import { todayInTimeZone } from "@/lib/dates";
import { getAccount } from "@/lib/db/accounts";
import { getProfilePrefs } from "@/lib/db/profile";
import { listTransactions } from "@/lib/db/transactions";
import { formatMoney } from "@/lib/finance/money";
import type { Messages } from "@/lib/i18n";

/**
 * One account: derived balance, actions, and its transactions by day.
 * Reads the session and params: render inside <Suspense>.
 */
export async function AccountDetail({
  params,
  messages,
}: {
  params: Promise<{ id: string }>;
  messages: Pick<Messages, "accounts" | "accountDetail" | "transactions">;
}) {
  const { id } = await params;
  const m = messages.accountDetail;
  const [account, prefs] = await Promise.all([getAccount(id), getProfilePrefs()]);

  if (!account) {
    return (
      <div className="flex flex-col gap-6 py-6">
        <BackLink href="/accounts" label={m.back} />
        <p className="py-16 text-center text-sm text-muted-foreground">
          {messages.accounts.form.errors.notFound}
        </p>
      </div>
    );
  }

  const { transactions, hasMore } = await listTransactions({ accountId: account.id });
  const negative = account.balance < 0n;
  const returnTo = `/accounts/${account.id}`;

  return (
    <div className="flex flex-col gap-6 py-6">
      <BackLink href="/accounts" label={m.back} />

      <section className="flex flex-col gap-4 rounded-xl border border-border p-4">
        <div className="flex items-center gap-3">
          <span
            className="flex size-10 shrink-0 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: account.color ?? "var(--muted-foreground)" }}
          >
            <AccountTypeIcon type={account.type} className="size-5" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <h2 className="truncate font-heading text-lg font-semibold tracking-tight">
              {account.name}
            </h2>
            <p className="truncate text-xs text-muted-foreground">
              {messages.accounts.types[account.type]}
              {account.archived ? ` · ${m.archived}` : ""}
            </p>
          </div>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{m.balance}</p>
          <p
            className={`font-heading text-3xl font-semibold tracking-tight tabular-nums ${
              negative ? "text-destructive" : ""
            }`}
          >
            {formatMoney(account.balance, account.currency, prefs.locale)}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {account.archived ? null : (
            <Link
              href={`/activity/new?account=${account.id}`}
              className={buttonVariants({ className: "h-11 gap-2" })}
            >
              <PlusIcon className="size-4" aria-hidden />
              {messages.transactions.add}
            </Link>
          )}
          <Link
            href={`/accounts/${account.id}/edit`}
            className={buttonVariants({
              variant: "outline",
              className: `h-11 gap-2 ${account.archived ? "col-span-2" : ""}`,
            })}
          >
            <PencilIcon className="size-4" aria-hidden />
            {m.edit}
          </Link>
        </div>
      </section>

      {transactions.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {messages.transactions.emptyAccount}
        </p>
      ) : (
        <TransactionDayList
          transactions={transactions}
          hasMore={hasMore}
          today={todayInTimeZone(new Date(), prefs.timezone)}
          locale={prefs.locale}
          returnTo={returnTo}
          showAccount={false}
          messages={messages.transactions}
        />
      )}
    </div>
  );
}
