"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { reconcileAccount } from "@/app/(app)/accounts/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { reconcileReturnPath } from "@/lib/accounts/reconcile-due";
import { parseReconcileAmount, type ReconcileErrorKey } from "@/lib/accounts/schemas";
import { FROM_HOME } from "@/lib/budget/month-param";
import { isDebtType, type AccountType } from "@/lib/finance/accounts";
import { formatMoney, minor, toMinor } from "@/lib/finance/money";
import { reconcileDifference, reconciledBalance } from "@/lib/finance/reconcile";
import { format, type Messages } from "@/lib/i18n";

/**
 * Reconcile (#41): type the real bank balance, see the difference, confirm.
 * The preview uses the same math as the server; the database recomputes the
 * difference from the ledger when saving.
 */
export function ReconcileForm({
  accountId,
  type,
  currency,
  appBalance,
  locale,
  fromHome = false,
  messages: m,
}: {
  accountId: string;
  type: AccountType;
  currency: string;
  /** The app's balance in minor units, as an exact integer string. */
  appBalance: string;
  locale: string;
  /** Opened from Home (#63): Cancel and saving go back there. */
  fromHome?: boolean;
  messages: Messages["accountDetail"]["reconcile"];
}) {
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<ReconcileErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  const balance = toMinor(appBalance);
  const typed = parseReconcileAmount(amount, currency);
  const difference = typed === null ? null : reconcileDifference(type, typed, balance);
  const money = (value: bigint) => formatMoney(minor(value), currency, locale);
  const absolute = (value: bigint) => money(value < 0n ? -value : value);

  function submit() {
    setError(null);
    if (typed === null) {
      setError("invalidAmount");
      return;
    }
    startTransition(async () => {
      // On success the action redirects (the account, or Home); a result only comes back on error.
      const result = await reconcileAccount(accountId, { amount }, fromHome ? FROM_HOME : undefined);
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="reconcile-amount">{isDebtType(type) ? m.debt : m.balance}</Label>
        <Input
          id="reconcile-amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder={m.amountPlaceholder}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="h-11 text-base tabular-nums"
          aria-invalid={error === "invalidAmount"}
          autoFocus
          required
        />
      </div>

      <dl className="flex flex-col gap-2 rounded-xl border border-border p-4 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">{m.appBalance}</dt>
          <dd className="tabular-nums">{money(balance)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">{m.bankBalance}</dt>
          <dd className="tabular-nums">
            {typed === null ? "—" : money(reconciledBalance(type, typed))}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border pt-2 font-medium">
          <dt>{m.difference}</dt>
          <dd className="tabular-nums">
            {difference === null ? "—" : `${difference > 0n ? "+" : ""}${money(difference)}`}
          </dd>
        </div>
      </dl>

      {difference !== null ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {difference === 0n
            ? m.matches
            : format(difference > 0n ? m.adjustIn : m.adjustOut, {
                amount: absolute(difference),
              })}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {m.errors[error]}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <Link
          href={reconcileReturnPath(accountId, fromHome ? FROM_HOME : undefined)}
          className={buttonVariants({ variant: "outline", className: "h-11" })}
        >
          {m.cancel}
        </Link>
        <Button type="submit" className="h-11" disabled={isPending || typed === null}>
          {isPending ? m.saving : m.confirm}
        </Button>
      </div>
    </form>
  );
}
