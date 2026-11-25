import { BackLink } from "@/components/shell/back-link";
import { DeleteTransactionButton } from "@/components/transactions/delete-transaction-button";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { categorySelectOptions } from "@/lib/categories/options";
import { listAccounts } from "@/lib/db/accounts";
import { listCategories } from "@/lib/db/categories";
import { listLabels } from "@/lib/db/labels";
import { getProfilePrefs } from "@/lib/db/profile";
import { getTransaction } from "@/lib/db/transactions";
import { formatAmountInput } from "@/lib/finance/money";
import { entryFromAmount } from "@/lib/finance/transactions";
import type { Messages } from "@/lib/i18n";
import { sortByName } from "@/lib/labels/sort";
import { safeReturnPath } from "@/lib/transactions/schemas";

/**
 * Edit form for one transaction, plus delete. `?from=` is where the user came
 * from (Activity or an account page). Engine rows are read-only.
 * Render inside <Suspense>.
 */
export async function EditTransactionLoader({
  params,
  searchParams,
  messages: m,
  labelMessages,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  messages: Messages["transactions"];
  labelMessages: Messages["labels"]["picker"];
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

  const header = (
    <div className="flex flex-col gap-1">
      <BackLink href={returnTo} label={m.form.back} />
      <h2 className="font-heading text-xl font-semibold tracking-tight">
        {tx?.transfer ? m.form.editTransferTitle : m.form.editTitle}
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
    return (
      <div className="flex flex-col gap-6 py-6">
        {header}
        <p className="py-16 text-center text-sm text-muted-foreground">{m.form.engineHint}</p>
      </div>
    );
  }

  const { kind, magnitude } = entryFromAmount(tx.amount);
  // A transfer opens as a whole, whichever leg was tapped: "from" is the leg going out.
  const counterpartId = tx.transfer?.counterpart?.accountId ?? "";
  const fromAccountId = tx.transfer && tx.amount > 0n ? counterpartId : tx.accountId;
  const toAccountId = tx.transfer ? (tx.amount > 0n ? tx.accountId : counterpartId) : "";
  // Active accounts, plus this transaction's own accounts even if archived.
  const accountOptions = accounts
    .filter(
      (account) => !account.archived || account.id === tx.accountId || account.id === counterpartId,
    )
    .map(({ id: accountId, name, currency, openingDate }) => ({
      id: accountId,
      name,
      currency,
      openingDate,
    }));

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
        defaults={{
          kind: tx.transfer ? "transfer" : kind,
          amount: formatAmountInput(magnitude, tx.account.currency),
          accountId: fromAccountId,
          categoryId: tx.category?.id ?? "",
          toAccountId,
          date: tx.date,
          note: tx.note ?? "",
          labels: sortByName(tx.labels, prefs.locale).map((label) => label.name),
        }}
      />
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
