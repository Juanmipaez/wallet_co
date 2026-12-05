"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { createExpectedIncome, updateExpectedIncome } from "@/app/(app)/budget/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SUPPORTED_CURRENCIES, type Currency } from "@/config/app";
import {
  EXPECTED_NOTE_MAX_LENGTH,
  type ExpectedIncomeErrorKey,
  type ExpectedIncomeFormInput,
} from "@/lib/budget/expected-income-schemas";
import type { Messages } from "@/lib/i18n";

export type ExpectedIncomeFormDefaults = {
  amount: string;
  currency: Currency;
  /** "" = no account. */
  accountId: string;
  /** "" = no category. */
  categoryId: string;
  date: string;
  note: string;
};

const SELECT =
  "h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30";

/**
 * Add or edit an item of expected income (#54). With an account the amount is
 * in its currency; without one the user picks the currency.
 */
export function ExpectedIncomeForm({
  itemId,
  month,
  defaults,
  accounts,
  categories,
  messages: m,
}: {
  /** Set when editing; omitted when adding. */
  itemId?: string;
  /** The Budget month to go back to. */
  month: string;
  defaults: ExpectedIncomeFormDefaults;
  accounts: { id: string; name: string; currency: string }[];
  /** Income categories, in tree order. */
  categories: { id: string; label: string }[];
  messages: Messages["budget"]["expected"];
}) {
  const f = m.form;
  const [values, setValues] = useState(defaults);
  const [error, setError] = useState<ExpectedIncomeErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  const set = <K extends keyof ExpectedIncomeFormDefaults>(key: K, value: ExpectedIncomeFormDefaults[K]) =>
    setValues((current) => ({ ...current, [key]: value }));
  const account = accounts.find((option) => option.id === values.accountId);
  const currency = account?.currency ?? values.currency;

  function submit() {
    setError(null);
    const input: ExpectedIncomeFormInput = values;
    startTransition(async () => {
      // On success the action redirects to the Budget; a result only comes back on error.
      const result = itemId
        ? await updateExpectedIncome(itemId, input, month)
        : await createExpectedIncome(input, month);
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
        <Label htmlFor="expected-amount">
          {f.amount} <span className="text-muted-foreground">({currency})</span>
        </Label>
        <Input
          id="expected-amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder={f.amountPlaceholder}
          value={values.amount}
          onChange={(event) => set("amount", event.target.value)}
          className="h-11 text-base tabular-nums"
          aria-invalid={error === "invalidAmount"}
          autoFocus={!itemId}
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="expected-account">{f.account}</Label>
        <select
          id="expected-account"
          className={SELECT}
          value={values.accountId}
          onChange={(event) => set("accountId", event.target.value)}
          aria-invalid={error === "accountNotFound"}
        >
          <option value="">{f.noAccount}</option>
          {accounts.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name} · {option.currency}
            </option>
          ))}
        </select>
      </div>

      {account ? null : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="expected-currency">{f.currency}</Label>
          <select
            id="expected-currency"
            className={SELECT}
            value={values.currency}
            onChange={(event) => set("currency", event.target.value as Currency)}
          >
            {SUPPORTED_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="expected-date">{f.date}</Label>
        <Input
          id="expected-date"
          type="date"
          value={values.date}
          onChange={(event) => set("date", event.target.value)}
          className="h-11 text-base"
          aria-invalid={error === "invalidDate"}
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="expected-category">{f.category}</Label>
        <select
          id="expected-category"
          className={SELECT}
          value={values.categoryId}
          onChange={(event) => set("categoryId", event.target.value)}
          aria-invalid={error === "categoryMismatch"}
        >
          <option value="">{f.noCategory}</option>
          {categories.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="expected-note">{f.note}</Label>
        <Input
          id="expected-note"
          autoComplete="off"
          maxLength={EXPECTED_NOTE_MAX_LENGTH}
          placeholder={f.notePlaceholder}
          value={values.note}
          onChange={(event) => set("note", event.target.value)}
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
          {f.cancel}
        </Link>
        <Button type="submit" className="h-11" disabled={isPending}>
          {isPending ? f.saving : f.save}
        </Button>
      </div>
    </form>
  );
}
