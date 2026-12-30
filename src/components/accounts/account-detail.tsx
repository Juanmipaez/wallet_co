import { PencilIcon, PlusIcon, ScaleIcon } from "lucide-react";
import Link from "next/link";

import { AccountRates } from "@/components/accounts/account-rates";
import { AccountTypeIcon } from "@/components/accounts/account-type-icon";
import { CardInstallments } from "@/components/accounts/card-installments";
import { CardLeakAlerts } from "@/components/accounts/card-leak-alerts";
import { CardStatement } from "@/components/accounts/card-statement";
import { BackLink } from "@/components/shell/back-link";
import { TransactionDayList } from "@/components/transactions/transaction-day-list";
import { buttonVariants } from "@/components/ui/button";
import { todayInTimeZone } from "@/lib/dates";
import { listAccountRates } from "@/lib/db/account-rates";
import { getAccount } from "@/lib/db/accounts";
import { cardPaysInFull } from "@/lib/db/card-leak";
import { listCardPurchases } from "@/lib/db/card-purchases";
import { getProfilePrefs } from "@/lib/db/profile";
import { listTransactions } from "@/lib/db/transactions";
import {
  engineKindOf,
  parseCardSettings,
  parseInterestSettings,
} from "@/lib/finance/engine-settings";
import { leakAlerts } from "@/lib/finance/leak";
import { formatMoney } from "@/lib/finance/money";
import { cycleOf } from "@/lib/finance/statement";
import { formatRateDate } from "@/lib/fx/notes";
import { format } from "@/lib/i18n";
import { getLocaleMessages } from "@/lib/i18n/server";

/**
 * One account: derived balance, actions, and its transactions by day.
 * Reads the session and params: render inside <Suspense>.
 */
export async function AccountDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [account, prefs] = await Promise.all([getAccount(id), getProfilePrefs()]);
  const messages = await getLocaleMessages();
  const m = messages.accountDetail;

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

  const engineKind = engineKindOf(account.type);
  const card = engineKind === "card" ? parseCardSettings(account.engineSettings) : null;
  // Cards always have a rate (installment interest); other accounts once interest is on.
  const showRates =
    engineKind === "card" ||
    (engineKind === "interest" && parseInterestSettings(account.engineSettings).interest_enabled);

  const today = todayInTimeZone(new Date(), prefs.timezone);
  const [{ transactions, hasMore }, rates, purchases, paysInFull] = await Promise.all([
    listTransactions({ accountId: account.id }),
    showRates ? listAccountRates(account.id) : Promise.resolve([]),
    card ? listCardPurchases(account.id, today) : Promise.resolve([]),
    card ? cardPaysInFull(account, card, today) : Promise.resolve(false),
  ]);
  const leaks = card ? leakAlerts(purchases, card, today, paysInFull) : [];
  const negative = account.balance < 0n;
  const returnTo = `/accounts/${account.id}`;
  // The balance is the app's simulation; this says how fresh the last check against the bank is.
  const reconciledDate = account.lastReconciledAt
    ? todayInTimeZone(new Date(account.lastReconciledAt), prefs.timezone)
    : null;
  const reconciledText =
    reconciledDate === null
      ? m.neverReconciled
      : reconciledDate === today
        ? m.reconciledToday
        : format(m.reconciledOn, { date: formatRateDate(reconciledDate, today, prefs.locale) });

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
              {card?.card_last4 ? ` · ${format(m.card.last4, { last4: card.card_last4 })}` : ""}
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
          <p className="mt-1 text-xs text-muted-foreground">{reconciledText}</p>
        </div>
        {engineKind === "card" ? (
          <p className="text-sm text-muted-foreground">
            {card
              ? format(m.card.days, { statement: card.statement_day, due: card.due_day })
              : m.card.notConfigured}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          {account.archived ? null : (
            <>
              <Link
                href={`/activity/new?account=${account.id}`}
                className={buttonVariants({ className: "col-span-2 h-11 gap-2" })}
              >
                <PlusIcon className="size-4" aria-hidden />
                {messages.transactions.add}
              </Link>
              <Link
                href={`/accounts/${account.id}/reconcile`}
                className={buttonVariants({ variant: "outline", className: "h-11 gap-2" })}
              >
                <ScaleIcon className="size-4" aria-hidden />
                {m.reconcile.action}
              </Link>
            </>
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

      {card ? (
        <>
          <CardStatement
            purchases={purchases}
            settings={card}
            today={today}
            currency={account.currency}
            locale={prefs.locale}
            messages={m.card}
          />
          <CardLeakAlerts
            accountId={account.id}
            alerts={leaks}
            presetCode={account.presetCode}
            today={today}
            currency={account.currency}
            locale={prefs.locale}
            messages={m.card.leak}
            noCategory={m.card.installments.noCategory}
          />
          <CardInstallments
            purchases={purchases}
            lastStatement={cycleOf(today, card).start}
            statementDay={card.statement_day}
            today={today}
            currency={account.currency}
            locale={prefs.locale}
            messages={m.card.installments}
          />
        </>
      ) : null}

      {showRates ? (
        <AccountRates
          accountId={account.id}
          rates={rates}
          today={today}
          locale={prefs.locale}
          messages={m.rates}
        />
      ) : null}

      {transactions.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {messages.transactions.emptyAccount}
        </p>
      ) : (
        <TransactionDayList
          transactions={transactions}
          hasMore={hasMore}
          today={today}
          locale={prefs.locale}
          returnTo={returnTo}
          showAccount={false}
          messages={messages.transactions}
        />
      )}
    </div>
  );
}
