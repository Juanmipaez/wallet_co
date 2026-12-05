"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { receiveExpectedIncome } from "@/app/(app)/budget/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  EXPECTED_NOTE_MAX_LENGTH,
  type ExpectedIncomeErrorKey,
  type ReceiveFormInput,
} from "@/lib/budget/expected-income-schemas";
import type { Messages } from "@/lib/i18n";

export type ReceiveFormDefaults = {
  /** "" = not chosen yet. */
  accountId: string;
  /** The expected amount, as typed, in `amountCurrency`. */
  amount: string;
  /** The currency the expected amount is in. */
  amountCurrency: string;
  /** "" = not chosen yet. */
  categoryId: string;
  date: string;
  note: string;
};

const SELECT =
  "h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30";

/**
 * "Mark received" (#54): records the income that arrived, pre-filled from the
 * item, and links the item to it. The amount is in the chosen account's
 * currency: when that isn't the expected currency, the field starts empty.
 */
export function ReceiveExpectedIncomeForm({
  itemId,
  month,
  from,
  defaults,
  accounts,
  categories,
  messages: m,
}: {
  itemId: string;
  /** The Budget month to go back to. */
  month: string;
  /** "home" when opened from Home (#61): saving goes back there instead. */
  from?: string;
  defaults: ReceiveFormDefaults;
  accounts: { id: string; name: string; currency: string }[];
  /** Income categories, in tree order. */
  categories: { id: string; label: string }[];
  messages: Messages["budget"]["expected"];
}) {
  const r = m.receive;
  const [accountId, setAccountId] = useState(defaults.accountId);
  const [amount, setAmount] = useState(defaults.amount);
  const [categoryId, setCategoryId] = useState(defaults.categoryId);
  const [date, setDate] = useState(defaults.date);
  const [note, setNote] = useState(defaults.note);
  const [error, setError] = useState<ExpectedIncomeErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  const account = accounts.find((option) => option.id === accountId);

  function chooseAccount(id: string) {
    const next = accounts.find((option) => option.id === id);
    const previous = account?.currency ?? defaults.amountCurrency;
    setAccountId(id);
    // The amount is in the account's currency: a different one can't keep it.
    if (next && next.currency !== previous) {
      setAmount(next.currency === defaults.amountCurrency ? defaults.amount : "");
    }
  }

  function submit() {
    setError(null);
    const input: ReceiveFormInput = { accountId, amount, categoryId, date, note };
    startTransition(async () => {
      // On success the action redirects (Budget, or Home); a result only comes back on error.
      const result = await receiveExpectedIncome(itemId, input, month, from);
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="receive-account">{r.account}</Label>
        <select
          id="receive-account"
          className={SELECT}
          value={accountId}
          onChange={(event) => chooseAccount(event.target.value)}
          aria-invalid={error === "missingAccount" || error === "accountNotFound"}
        >
          <option value="" disabled>
            {r.chooseAccount}
          </option>
          {accounts.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name} · {option.currency}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="receive-amount">
          {r.amount}
          {account ? <span className="text-muted-foreground"> ({account.currency})</span> : null}
        </Label>
        <Input
          id="receive-amount"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="h-11 text-base tabular-nums"
          aria-invalid={error === "invalidAmount"}
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="receive-category">{r.category}</Label>
        <select
          id="receive-category"
          className={SELECT}
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          aria-invalid={error === "missingCategory" || error === "categoryMismatch"}
        >
          <option value="" disabled>
            {r.chooseCategory}
          </option>
          {categories.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="receive-date">{r.date}</Label>
        <Input
          id="receive-date"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="h-11 text-base"
          aria-invalid={error === "invalidDate"}
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="receive-note">{r.note}</Label>
        <Input
          id="receive-note"
          autoComplete="off"
          maxLength={EXPECTED_NOTE_MAX_LENGTH}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className="h-11 text-base"
          aria-invalid={error === "noteTooLong"}
        />
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {m.errors[error]}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <Link
          href={`/budget?month=${month}`}
          className={buttonVariants({ variant: "outline", className: "h-11" })}
        >
          {r.cancel}
        </Link>
        <Button type="submit" className="h-11" disabled={isPending}>
          {isPending ? r.saving : r.confirm}
        </Button>
      </div>
    </form>
  );
}
