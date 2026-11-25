"use client";

import { useState, useTransition } from "react";

import {
  createTransaction,
  createTransfer,
  updateTransaction,
  updateTransfer,
} from "@/app/(app)/activity/actions";
import { LabelPicker } from "@/components/labels/label-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CategorySelectOption } from "@/lib/categories/options";
import type { Label as LabelOption } from "@/lib/db/labels";
import { formatMoney, parseAmount } from "@/lib/finance/money";
import {
  ENTRY_KINDS,
  FORM_KINDS,
  signedAmount,
  type FormKind,
} from "@/lib/finance/transactions";
import { format, type Messages } from "@/lib/i18n";
import { transferTargets } from "@/lib/transactions/quick-add";
import { NOTE_MAX_LENGTH, type TransactionErrorKey } from "@/lib/transactions/schemas";

export type TransactionFormDefaults = {
  kind: FormKind;
  /** Positive, as typed. */
  amount: string;
  /** For a transfer: the account the money leaves. */
  accountId: string;
  /** Expense/income only. "" = not chosen yet. */
  categoryId: string;
  /** Transfer only: the account the money goes to. "" = not chosen yet. */
  toAccountId: string;
  date: string;
  note: string;
  /** Expense/income only: label names, existing or new (#22). */
  labels: string[];
};

export type AccountOption = {
  id: string;
  name: string;
  currency: string;
  openingDate: string;
};

const KIND_LABEL: Record<FormKind, (m: Messages["transactions"]["form"]) => string> = {
  expense: (m) => m.kindExpense,
  income: (m) => m.kindIncome,
  transfer: (m) => m.kindTransfer,
};

const SELECT =
  "h-11 w-full rounded-lg border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30";

export function TransactionForm({
  messages: m,
  labelMessages,
  transactionId,
  transferGroupId,
  defaults,
  accounts,
  categories,
  labels,
  returnTo,
  locale,
}: {
  messages: Messages["transactions"]["form"];
  labelMessages: Messages["labels"]["picker"];
  /** Set when editing an expense or income; omitted when creating. */
  transactionId?: string;
  /** Set when editing a transfer: both legs are saved together. */
  transferGroupId?: string;
  defaults: TransactionFormDefaults;
  accounts: AccountOption[];
  categories: CategorySelectOption[];
  /** The user's labels, sorted. */
  labels: LabelOption[];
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

  const editing = transactionId !== undefined || transferGroupId !== undefined;
  const isTransfer = values.kind === "transfer";
  // Creating: all three kinds. Editing: an entry can switch expense ↔ income;
  // a transfer stays a transfer (delete it and record it again to change that).
  const kinds = !editing ? FORM_KINDS : transferGroupId ? [] : ENTRY_KINDS;
  const account = accounts.find((option) => option.id === values.accountId);
  const categoryOptions = categories.filter((option) => option.kind === values.kind);
  const targets = transferTargets(accounts, values.accountId);

  // Live preview of what the typed amount means ("25k" → −$ 25.000).
  const magnitude =
    account && values.amount.trim() !== "" ? parseAmount(values.amount, account.currency) : null;
  const preview =
    account && magnitude !== null && magnitude > 0n
      ? formatMoney(
          values.kind === "transfer" ? magnitude : signedAmount(values.kind, magnitude),
          account.currency,
          locale,
        )
      : null;
  const beforeOpening = account !== undefined && values.date < account.openingDate;

  function submit() {
    setError(null);
    startTransition(async () => {
      // On success the action redirects; a result only comes back on error.
      const { kind, amount, accountId, categoryId, toAccountId, date, note, labels } = values;
      let result;
      if (kind === "transfer") {
        const transfer = { amount, fromAccountId: accountId, toAccountId, date, note };
        result = transferGroupId
          ? await updateTransfer(transferGroupId, transfer, returnTo)
          : await createTransfer(transfer, returnTo);
      } else {
        const entry = { kind, amount, accountId, categoryId, date, note, labels };
        result = transactionId
          ? await updateTransaction(transactionId, entry, returnTo)
          : await createTransaction(entry, returnTo);
      }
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
      {kinds.length > 0 ? (
        <fieldset
          className={`grid gap-1 rounded-xl bg-muted p-1 ${kinds.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}
        >
          <legend className="sr-only">{kinds.map((kind) => KIND_LABEL[kind](m)).join(" / ")}</legend>
          {kinds.map((kind) => (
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
                  setValues((current) => ({ ...current, kind, categoryId: "", toAccountId: "" }))
                }
                className="sr-only"
              />
              {KIND_LABEL[kind](m)}
            </label>
          ))}
        </fieldset>
      ) : null}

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
        <Label htmlFor="tx-account">{isTransfer ? m.fromAccount : m.account}</Label>
        <select
          id="tx-account"
          value={values.accountId}
          onChange={(event) =>
            // The "to" account must differ and share the currency: re-pick it.
            setValues((current) => ({ ...current, accountId: event.target.value, toAccountId: "" }))
          }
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

      {isTransfer ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="tx-to-account">{m.toAccount}</Label>
          <select
            id="tx-to-account"
            value={values.toAccountId}
            onChange={(event) => set("toAccountId", event.target.value)}
            className={SELECT}
            aria-invalid={
              error === "missingToAccount" || error === "sameAccount" || error === "currencyMismatch"
            }
            aria-describedby={targets.length === 0 ? "tx-to-account-hint" : undefined}
            required
          >
            <option value="" disabled>
              {m.toAccountPlaceholder}
            </option>
            {targets.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name} · {option.currency}
              </option>
            ))}
          </select>
          {targets.length === 0 ? (
            <p id="tx-to-account-hint" className="text-xs text-muted-foreground">
              {m.noTransferTargets}
            </p>
          ) : null}
        </div>
      ) : (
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
      )}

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

      {/* A transfer is neither spending nor income: no labels (#22). */}
      {isTransfer ? null : (
        <LabelPicker
          id="tx-labels"
          labels={labels}
          value={values.labels}
          onChange={(names) => set("labels", names)}
          messages={labelMessages}
        />
      )}

      {errorText ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {errorText}
        </p>
      ) : null}

      <Button
        type="submit"
        className="h-11 w-full"
        disabled={
          isPending ||
          values.amount.trim() === "" ||
          (isTransfer ? values.toAccountId === "" : values.categoryId === "")
        }
      >
        {isPending ? m.saving : m.save}
      </Button>
    </form>
  );
}
