"use client";

import { useState, useTransition } from "react";

import { createTransaction, updateTransaction } from "@/app/(app)/activity/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CategorySelectOption } from "@/lib/categories/options";
import { formatMoney, parseAmount } from "@/lib/finance/money";
import { ENTRY_KINDS, signedAmount, type EntryKind } from "@/lib/finance/transactions";
import { format, type Messages } from "@/lib/i18n";
import { NOTE_MAX_LENGTH, type TransactionErrorKey } from "@/lib/transactions/schemas";

export type TransactionFormDefaults = {
  kind: EntryKind;
  /** Positive, as typed. */
  amount: string;
  accountId: string;
  /** "" = not chosen yet. */
  categoryId: string;
  date: string;
  note: string;
};

export type AccountOption = {
  id: string;
  name: string;
  currency: string;
  openingDate: string;
};

const SELECT =
  "h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30";

export function TransactionForm({
  messages: m,
  transactionId,
  defaults,
  accounts,
  categories,
  returnTo,
  locale,
}: {
  messages: Messages["transactions"]["form"];
  /** Set when editing; omitted when creating. */
  transactionId?: string;
  defaults: TransactionFormDefaults;
  accounts: AccountOption[];
  categories: CategorySelectOption[];
  /** Where to go after saving: /activity or /accounts/<id>. */
  returnTo: string;
  locale: string;
}) {
  const [values, setValues] = useState(defaults);
  const [error, setError] = useState<TransactionErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  const set = <K extends keyof TransactionFormDefaults>(
    key: K,
    value: TransactionFormDefaults[K],
  ) => setValues((current) => ({ ...current, [key]: value }));

  const account = accounts.find((option) => option.id === values.accountId);
  const categoryOptions = categories.filter((option) => option.kind === values.kind);

  // Live preview of what the typed amount means ("25k" → −$ 25.000).
  const magnitude =
    account && values.amount.trim() !== "" ? parseAmount(values.amount, account.currency) : null;
  const preview =
    account && magnitude !== null && magnitude > 0n
      ? formatMoney(signedAmount(values.kind, magnitude), account.currency, locale)
      : null;
  const beforeOpening = account !== undefined && values.date < account.openingDate;

  function submit() {
    setError(null);
    startTransition(async () => {
      // On success the action redirects; a result only comes back on error.
      const result = transactionId
        ? await updateTransaction(transactionId, values, returnTo)
        : await createTransaction(values, returnTo);
      if (!result.ok) setError(result.error);
    });
  }

  const errorText = error ? m.errors[error] : null;

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <fieldset className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        <legend className="sr-only">{m.kindExpense} / {m.kindIncome}</legend>
        {ENTRY_KINDS.map((kind) => (
          <label
            key={kind}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg text-sm font-medium text-muted-foreground transition-colors has-checked:bg-background has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name="kind"
              value={kind}
              checked={values.kind === kind}
              onChange={() =>
                // Categories are per kind, so a kind change clears the choice.
                setValues((current) => ({ ...current, kind, categoryId: "" }))
              }
              className="sr-only"
            />
            {kind === "expense" ? m.kindExpense : m.kindIncome}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="tx-amount">{m.amount}</Label>
        <Input
          id="tx-amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder={m.amountPlaceholder}
          value={values.amount}
          onChange={(event) => set("amount", event.target.value)}
          className="h-14 text-2xl font-semibold tabular-nums"
          aria-invalid={error === "invalidAmount"}
          aria-describedby="tx-amount-hint"
          autoFocus={!transactionId}
          required
        />
        <p
          id="tx-amount-hint"
          className={`text-xs tabular-nums ${
            preview && values.kind === "expense" ? "text-destructive" : "text-muted-foreground"
          }`}
        >
          {preview ?? m.amountHint}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="tx-account">{m.account}</Label>
        <select
          id="tx-account"
          value={values.accountId}
          onChange={(event) => set("accountId", event.target.value)}
          className={SELECT}
          aria-invalid={error === "accountNotFound"}
        >
          {accounts.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name} · {option.currency}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="tx-category">{m.category}</Label>
        <select
          id="tx-category"
          value={values.categoryId}
          onChange={(event) => set("categoryId", event.target.value)}
          className={SELECT}
          aria-invalid={error === "missingCategory" || error === "categoryMismatch"}
          required
        >
          <option value="" disabled>
            {m.categoryPlaceholder}
          </option>
          {categoryOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="tx-date">{m.date}</Label>
        <Input
          id="tx-date"
          type="date"
          value={values.date}
          onChange={(event) => set("date", event.target.value)}
          className="h-11 text-base"
          aria-invalid={error === "invalidDate"}
          aria-describedby={beforeOpening ? "tx-date-hint" : undefined}
          required
        />
        {beforeOpening && account ? (
          <p id="tx-date-hint" className="text-xs text-muted-foreground">
            {format(m.dateBeforeOpening, { date: account.openingDate })}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="tx-note">{m.note}</Label>
        <Input
          id="tx-note"
          placeholder={m.notePlaceholder}
          maxLength={NOTE_MAX_LENGTH}
          value={values.note}
          onChange={(event) => set("note", event.target.value)}
          className="h-11 text-base"
          aria-invalid={error === "noteTooLong"}
        />
      </div>

      {errorText ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {errorText}
        </p>
      ) : null}

      <Button
        type="submit"
        className="h-11 w-full"
        disabled={isPending || values.amount.trim() === "" || values.categoryId === ""}
      >
        {isPending ? m.saving : m.save}
      </Button>
    </form>
  );
}
