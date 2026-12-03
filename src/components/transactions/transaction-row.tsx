import { ArrowLeftRightIcon } from "lucide-react";
import Link from "next/link";

import { CategoryIcon } from "@/components/categories/category-icon";
import { LabelChip } from "@/components/labels/label-chip";
import type { Transaction } from "@/lib/db/transactions";
import { formatMoney } from "@/lib/finance/money";
import { format } from "@/lib/i18n";
import { sortByName } from "@/lib/labels/sort";

/**
 * One transaction: category icon, category, note, account and labels, signed amount.
 * A transfer leg shows "Nequi → BBVA" in a neutral colour: it's neither spending
 * nor income. Opens the edit form; `returnTo` brings the user back.
 */
export function TransactionRow({
  transaction: tx,
  locale,
  returnTo,
  showAccount,
  uncategorized,
  transferTitle,
  gmfLabel,
  installmentsLabel,
}: {
  transaction: Transaction;
  locale: string;
  returnTo: string;
  /** False on an account's own page, where the account is obvious. */
  showAccount: boolean;
  uncategorized: string;
  /** e.g. "{from} → {to}". */
  transferTitle: string;
  /** e.g. "4×1000 {amount}", under the amount when the outflow paid GMF. */
  gmfLabel: string;
  /** e.g. "{count} cuotas", for a card purchase in more than one installment (#38). */
  installmentsLabel: string;
}) {
  const other = tx.transfer?.counterpart?.name ?? "…";
  const title = tx.transfer
    ? format(transferTitle, {
        from: tx.amount < 0n ? tx.account.name : other,
        to: tx.amount < 0n ? other : tx.account.name,
      })
    : (tx.category?.name ?? uncategorized);
  // One installment is the usual case: only say so when there are more.
  const installments =
    tx.cardPurchase && tx.cardPurchase.installments > 1
      ? format(installmentsLabel, { count: tx.cardPurchase.installments })
      : null;
  const subtitle = [installments, tx.note, showAccount ? tx.account.name : null]
    .filter(Boolean)
    .join(" · ");
  const negative = tx.amount < 0n;
  const labels = sortByName(tx.labels, locale);

  return (
    <li>
      <Link
        href={`/activity/${tx.id}/edit?from=${encodeURIComponent(returnTo)}`}
        className="flex min-h-16 items-center gap-3 rounded-xl px-3 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: tx.category?.color ?? "var(--muted-foreground)" }}
        >
          {tx.transfer ? (
            <ArrowLeftRightIcon className="size-5" aria-hidden />
          ) : (
            <CategoryIcon icon={tx.category?.icon ?? null} className="size-5" />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{title}</span>
          {subtitle || labels.length > 0 ? (
            <span className="flex min-w-0 items-center gap-1 overflow-hidden">
              {subtitle ? (
                <span className="truncate text-xs text-muted-foreground">{subtitle}</span>
              ) : null}
              {labels.map((label) => (
                <LabelChip key={label.id} label={label} />
              ))}
            </span>
          ) : null}
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span
            className={`font-medium tabular-nums ${
              tx.transfer
                ? ""
                : negative
                  ? "text-destructive"
                  : "text-emerald-600 dark:text-emerald-400"
            }`}
          >
            {formatMoney(tx.amount, tx.account.currency, locale)}
          </span>
          {tx.gmfFee !== null ? (
            <span className="text-xs text-muted-foreground tabular-nums">
              {format(gmfLabel, { amount: formatMoney(tx.gmfFee, tx.account.currency, locale) })}
            </span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}
