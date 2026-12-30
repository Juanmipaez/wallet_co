import { BackLink } from "@/components/shell/back-link";
import Link from "next/link";

import { DeleteTransactionButton } from "@/components/transactions/delete-transaction-button";
import { EngineMath } from "@/components/transactions/engine-math";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { categorySelectOptions } from "@/lib/categories/options";
import { listAccounts } from "@/lib/db/accounts";
import { todayInTimeZone } from "@/lib/dates";
import { listCategories } from "@/lib/db/categories";
import { getEngineMath } from "@/lib/db/engine-math";
import { getRateRowsOn } from "@/lib/db/fx";
import { listLabels } from "@/lib/db/labels";
import { getProfilePrefs } from "@/lib/db/profile";
import { getTransaction } from "@/lib/db/transactions";
import { parseCardSettings } from "@/lib/finance/engine-settings";
import { formatAmountInput, formatMoney, minor } from "@/lib/finance/money";
import { entryFromAmount } from "@/lib/finance/transactions";
import { format } from "@/lib/i18n";
import { getLocaleMessages } from "@/lib/i18n/server";
import { sortByName } from "@/lib/labels/sort";
import { installmentDefaults } from "@/lib/transactions/installments";
import { safeReturnPath } from "@/lib/transactions/schemas";

/**
 * Edit form for one transaction, plus delete. `?from=` is where the user came
 * from (Activity or an account page). Engine rows are read-only and show how
 * they were worked out (#42); reconcile adjustments can only be deleted.
 * Render inside <Suspense>.
 */
export async function EditTransactionLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, { from }] = await Promise.all([params, searchParams]);
  const returnTo = safeReturnPath(from);
  const [tx, accounts, categories, labels, prefs] = await Promise.all([
    getTransaction(id),
    listAccounts(),
    listCategories(),
    listLabels(),
    getProfilePrefs(),
  ]);
  const messages = await getLocaleMessages();
  const m = messages.transactions;
  const labelMessages = messages.labels.picker;

  const header = (
    <div className="flex flex-col gap-1">
      <BackLink href={returnTo} label={m.form.back} />
      <h2 className="font-heading text-xl font-semibold tracking-tight">
        {tx?.source === "engine"
          ? m.math.title
          : tx?.transfer
            ? m.form.editTransferTitle
            : m.form.editTitle}
      </h2>
    </div>
  );

  if (!tx) {
    return (
      <div className="flex flex-col gap-6 py-6">
        {header}
        <p className="py-16 text-center text-sm text-muted-foreground">{m.form.errors.notFound}</p>
      </div>
    );
  }

  if (tx.source === "engine") {
    const math = await getEngineMath(tx.id);
    return (
      <div className="flex flex-col gap-6 py-6">
        {header}
        {math ? (
          <EngineMath
            math={math}
            date={tx.date}
            today={todayInTimeZone(new Date(), prefs.timezone)}
            locale={prefs.locale}
            returnTo={returnTo}
            messages={m}
          />
        ) : (
          <p className="py-16 text-center text-sm text-muted-foreground">{m.math.readOnly}</p>
        )}
      </div>
    );
  }

  // A reconcile adjustment (#41) can only be deleted; reconciling again corrects it.
  if (tx.source === "reconcile") {
    return (
      <div className="flex flex-col gap-6 py-6">
        {header}
        <p className="py-10 text-center text-sm text-muted-foreground">{m.form.reconcileHint}</p>
        <DeleteTransactionButton transactionId={tx.id} returnTo={returnTo} messages={m.form} />
      </div>
    );
  }

  const { kind, magnitude } = entryFromAmount(tx.amount);
  // A transfer opens as a whole, whichever leg was tapped: "from" is the leg going out.
  const counterpart = tx.transfer?.counterpart ?? null;
  const counterpartId = counterpart?.accountId ?? "";
  const tappedIsOut = tx.amount < 0n;
  const fromAccountId = tx.transfer && !tappedIsOut ? counterpartId : tx.accountId;
  const toAccountId = tx.transfer ? (tappedIsOut ? counterpartId : tx.accountId) : "";
  // Each leg in its own currency (#23): the amount is what left, received what arrived.
  const tapped = { amount: tx.amount, currency: tx.account.currency };
  const other = counterpart
    ? { amount: counterpart.amount, currency: counterpart.currency }
    : tapped;
  const outLeg = tappedIsOut ? tapped : other;
  const inLeg = tappedIsOut ? other : tapped;
  const amountText = tx.transfer
    ? formatAmountInput(minor(-outLeg.amount), outLeg.currency)
    : formatAmountInput(magnitude, tx.account.currency);
  const receivedAmount =
    tx.transfer && inLeg.currency !== outLeg.currency
      ? formatAmountInput(inLeg.amount, inLeg.currency)
      : null;
  // Active accounts, plus this transaction's own accounts even if archived.
  const accountOptions = accounts
    .filter(
      (account) => !account.archived || account.id === tx.accountId || account.id === counterpartId,
    )
    .map(({ id: accountId, name, currency, openingDate, type, engineSettings }) => ({
      id: accountId,
      name,
      currency,
      openingDate,
      installments:
        type === "credit_card" ? installmentDefaults(parseCardSettings(engineSettings)) : null,
    }));
  // A card expense opens with its saved installments (#38). One recorded before
  // #38 has none and counts as 1, so it opens at 1, not at the card's default.
  const onCard = accounts.some(
    (account) => account.id === tx.accountId && account.type === "credit_card",
  );
  const installmentsChoice =
    tx.cardPurchase !== null
      ? { accountId: tx.accountId, count: tx.cardPurchase.installments }
      : onCard && tx.kind === "expense"
        ? { accountId: tx.accountId, count: 1 }
        : null;

  // Only needed when a transfer is switched to accounts in other currencies (#23).
  const fxRates =
    tx.transfer && new Set(accountOptions.map((account) => account.currency)).size > 1
      ? await getRateRowsOn(todayInTimeZone(new Date(), prefs.timezone))
      : [];

  return (
    <div className="flex flex-col gap-6 py-6">
      {header}
      <TransactionForm
        messages={m.form}
        labelMessages={labelMessages}
        locale={prefs.locale}
        transactionId={tx.transfer ? undefined : tx.id}
        transferGroupId={tx.transfer?.groupId}
        returnTo={returnTo}
        accounts={accountOptions}
        categories={categorySelectOptions(categories, prefs.locale, tx.category?.id ?? null)}
        labels={sortByName(labels, prefs.locale)}
        fxRates={fxRates}
        defaults={{
          kind: tx.transfer ? "transfer" : kind,
          amount: amountText,
          accountId: fromAccountId,
          categoryId: tx.category?.id ?? "",
          toAccountId,
          receivedAmount,
          date: tx.date,
          note: tx.note ?? "",
          labels: sortByName(tx.labels, prefs.locale).map((label) => label.name),
          installmentsChoice,
          isInternational: tx.cardPurchase?.isInternational ?? false,
        }}
      />
      {tx.gmfFeeId !== null && tx.gmfFee !== null ? (
        <Link
          href={`/activity/${tx.gmfFeeId}/edit?from=${encodeURIComponent(returnTo)}`}
          className="flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {format(m.math.gmf.link, { amount: formatMoney(tx.gmfFee, tx.account.currency, prefs.locale) })}
        </Link>
      ) : null}
      <div className="border-t border-border pt-6">
        <DeleteTransactionButton
          transactionId={tx.id}
          transferGroupId={tx.transfer?.groupId}
          returnTo={returnTo}
          messages={m.form}
        />
      </div>
    </div>
  );
}
