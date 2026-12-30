"use client";

import { CalendarIcon, CheckIcon, ChevronDownIcon, ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";

import { quickAddTransaction, quickAddTransfer } from "@/app/(app)/activity/actions";
import { LabelPicker } from "@/components/labels/label-picker";
import { AccountChips } from "@/components/quick-add/account-chips";
import { CategoryChips } from "@/components/quick-add/category-chips";
import { NumberPad } from "@/components/quick-add/number-pad";
import { InstallmentsField } from "@/components/transactions/installments-field";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEFAULT_LOCALE } from "@/config/app";
import { categorySelectOptions } from "@/lib/categories/options";
import type { QuickAddData } from "@/lib/db/quick-add";
import { evaluateAmount, isCalcOperator, trimTrailingOperator } from "@/lib/finance/calc";
import { formatMoney, type Minor } from "@/lib/finance/money";
import { FORM_KINDS, signedAmount, type FormKind } from "@/lib/finance/transactions";
import { format, type Messages } from "@/lib/i18n";
import { effectiveInstallments, type InstallmentsChoice } from "@/lib/transactions/installments";
import { applyPadKey, type PadKey } from "@/lib/transactions/pad";
import { pickAccount, rankCategoryChips, transferTargets } from "@/lib/transactions/quick-add";
import {
  formatRate,
  ratesFromRows,
  suggestReceived,
  typedRate,
} from "@/lib/transactions/transfer-amounts";
import { NOTE_MAX_LENGTH, type TransactionErrorKey } from "@/lib/transactions/schemas";

export type QuickAddSaved = {
  kind: FormKind;
  /** What Undo deletes: the transaction id, or a transfer's group id. */
  id: string;
  /** Already formatted, e.g. "-$ 25.000". */
  amountText: string;
  /** The category name, or "Nequi → BBVA" for a transfer. */
  detail: string;
};

type Panel = "main" | "categories" | "accounts" | "options";

/** Physical keyboard → pad keys (desktop). */
const KEYBOARD: Readonly<Record<string, PadKey>> = {
  ",": ",",
  ".": ",",
  k: "k",
  m: "m",
  "+": "+",
  "-": "−",
  "*": "×",
  "/": "÷",
  Backspace: "⌫",
  Delete: "C",
};

const LIST_ITEM =
  "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 aria-pressed:bg-muted aria-pressed:font-medium";

/**
 * The quick-add body: kind toggle, amount, category chips, account, pad, save.
 * amount → category → save = 3 taps (SPEC §8.1). The pad works before the
 * data arrives; chips and save wait for it.
 */
export function QuickAddSheet({
  data,
  status,
  onRetry,
  onSaved,
  messages,
}: {
  data: QuickAddData | null;
  status: "loading" | "error" | "ready";
  onRetry: () => void;
  onSaved: (saved: QuickAddSaved) => void;
  messages: {
    quickAdd: Messages["quickAdd"];
    errors: Messages["transactions"]["form"]["errors"];
    labels: Messages["labels"]["picker"];
  };
}) {
  const m = messages.quickAdd;
  const [kind, setKind] = useState<FormKind>("expense");
  const [expression, setExpression] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  /** Set only when the user picks an account; otherwise it follows the category. */
  const [chosenAccountId, setChosenAccountId] = useState<string | null>(null);
  /** Transfer only: the account the money goes to. */
  const [toAccountId, setToAccountId] = useState<string | null>(null);
  /**
   * Cross-currency transfer only (#23): what the "to" account received, as
   * typed. null = follow the suggestion from today's rate.
   */
  const [receivedText, setReceivedText] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [note, setNote] = useState("");
  /** Expense/income only (#22): label names, existing or new. */
  const [labels, setLabels] = useState<string[]>([]);
  /** Card expenses only (#38): null = the card's default. */
  const [installmentsChoice, setInstallmentsChoice] = useState<InstallmentsChoice>(null);
  const [isInternational, setIsInternational] = useState(false);
  const [panel, setPanel] = useState<Panel>("main");
  const [error, setError] = useState<TransactionErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  const locale = data?.locale ?? DEFAULT_LOCALE;
  const today = data?.today ?? "";
  const effectiveDate = date ?? today;
  const accountId = data
    ? (chosenAccountId ??
      pickAccount({
        categoryId,
        lastByCategory: new Map(Object.entries(data.lastByCategory)),
        lastOverall: data.lastOverall,
        active: data.accounts.map((account) => account.id),
      }))
    : null;
  const account = data?.accounts.find((option) => option.id === accountId) ?? null;
  const isTransfer = kind === "transfer";
  // Card expenses (#38): installments from the card unless the user picks, so
  // saving takes no extra tap.
  const cardDefaults = kind === "expense" ? (account?.installments ?? null) : null;
  const installments =
    account && cardDefaults
      ? effectiveInstallments(installmentsChoice, account.id, cardDefaults, isInternational)
      : null;
  // "To" chips follow the "from" account: any other account.
  const targets = data ? transferTargets(data.accounts, accountId) : [];
  const toAccount = targets.find((option) => option.id === toAccountId) ?? null;
  const crossCurrency =
    isTransfer && account !== null && toAccount !== null && toAccount.currency !== account.currency;
  const rates = useMemo(() => ratesFromRows(data?.fxRates ?? []), [data?.fxRates]);

  // Amount: the expression's value, previewed even while an operator is pending.
  const ready = trimTrailingOperator(expression);
  const magnitude: Minor | null =
    account && ready !== "" ? evaluateAmount(ready, account.currency) : null;
  const amountText =
    account && magnitude !== null
      ? formatMoney(isTransfer ? magnitude : signedAmount(kind, magnitude), account.currency, locale)
      : null;
  const showsMath = [...expression].some(isCalcOperator);

  // Cross-currency: what arrives, pre-filled from today's rate until edited.
  const received =
    crossCurrency && account && toAccount
      ? (receivedText ?? suggestReceived(ready, account.currency, toAccount.currency, rates))
      : "";
  const receivedRate =
    crossCurrency && account && toAccount
      ? typedRate(ready, received, account.currency, toAccount.currency)
      : null;

  // Chips: top 8 by usage; a category picked from "Más" takes the last chip's place.
  const ranked =
    data && !isTransfer
      ? rankCategoryChips(data.categories, new Map(Object.entries(data.usage)), kind, locale)
      : [];
  const picked = data?.categories.find((category) => category.id === categoryId);
  const chips =
    picked && !ranked.some((category) => category.id === picked.id)
      ? [picked, ...ranked.slice(0, -1)]
      : ranked;
  const allOptions = data
    ? categorySelectOptions(data.categories, locale).filter((option) => option.kind === kind)
    : [];

  const canSave =
    !isPending &&
    magnitude !== null &&
    account !== null &&
    effectiveDate !== "" &&
    (isTransfer ? toAccount !== null && (!crossCurrency || receivedRate !== null) : categoryId !== null);

  function press(key: PadKey) {
    setError(null);
    setExpression((current) => applyPadKey(current, key));
  }

  function changeKind(next: FormKind) {
    // Categories are per kind, so a kind change clears the choice.
    setKind(next);
    setCategoryId(null);
    setToAccountId(null);
    setReceivedText(null);
    setError(null);
  }

  function save() {
    if (!canSave || !account || amountText === null) return;
    setError(null);
    if (isTransfer) {
      if (!toAccount) return;
      startTransition(async () => {
        const result = await quickAddTransfer({
          amount: ready,
          fromAccountId: account.id,
          toAccountId: toAccount.id,
          receivedAmount: crossCurrency ? received : "",
          date: effectiveDate,
          note,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onSaved({
          kind,
          id: result.data.groupId,
          amountText,
          detail: format(m.transferDetail, { from: account.name, to: toAccount.name }),
        });
      });
      return;
    }
    if (categoryId === null) return;
    startTransition(async () => {
      const result = await quickAddTransaction({
        kind,
        amount: ready,
        accountId: account.id,
        categoryId,
        date: effectiveDate,
        note,
        labels,
        installments: installments ?? undefined,
        isInternational,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved({ kind, id: result.data.id, amountText, detail: picked?.name ?? "" });
    });
  }

  if (status === "ready" && data && data.accounts.length === 0) {
    return (
      <div className="flex flex-col items-center gap-6 px-4 py-10 text-center">
        <p className="max-w-xs text-sm text-muted-foreground">{m.noAccounts}</p>
        <Link href="/accounts/new" className={buttonVariants({ className: "h-11 w-full max-w-xs" })}>
          {m.createAccount}
        </Link>
      </div>
    );
  }

  const back = (
    <button
      type="button"
      onClick={() => setPanel("main")}
      className="-ml-2 flex min-h-11 w-fit items-center gap-1 rounded-lg pr-3 pl-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <ChevronLeftIcon className="size-5" aria-hidden />
      {m.back}
    </button>
  );

  return (
    <div
      className="flex flex-col gap-3 px-4 pb-4"
      onKeyDown={(event) => {
        // Desktop: type on the keyboard. Leave real inputs (date, note) alone.
        if (event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey) return;
        if (event.key === "Enter") {
          event.preventDefault();
          save();
          return;
        }
        const key = /^\d$/.test(event.key) ? (event.key as PadKey) : KEYBOARD[event.key];
        if (key) {
          event.preventDefault();
          press(key);
        }
      }}
    >
      <fieldset className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
        <legend className="sr-only">
          {m.expense} / {m.income} / {m.transfer}
        </legend>
        {FORM_KINDS.map((option) => (
          <label
            key={option}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg text-sm font-medium text-muted-foreground transition-colors has-checked:bg-background has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring/50 motion-reduce:transition-none"
          >
            <input
              type="radio"
              name="quick-add-kind"
              value={option}
              checked={kind === option}
              onChange={() => changeKind(option)}
              className="sr-only"
            />
            {m[option]}
          </label>
        ))}
      </fieldset>

      {/* Amount: the result big, the math small above it. */}
      <output
        aria-label={m.amount}
        aria-live="polite"
        className="flex min-h-18 flex-col items-end justify-end px-1"
      >
        <span className="h-5 truncate text-sm text-muted-foreground tabular-nums">
          {showsMath ? expression : ""}
        </span>
        <span
          className={`truncate font-heading text-4xl font-semibold tracking-tight tabular-nums ${
            expression !== "" && amountText === null && account
              ? "text-muted-foreground"
              : kind === "income"
                ? "text-emerald-600 dark:text-emerald-400"
                : ""
          }`}
        >
          {amountText ?? (expression || (account ? formatMoney(0n as Minor, account.currency, locale) : "0"))}
        </span>
      </output>

      {crossCurrency && toAccount ? (
        // Cross-currency (#23): pre-filled, so saving still takes no extra tap.
        <div className="flex items-center gap-3 px-1">
          <Label htmlFor="quick-add-received" className="shrink-0 text-muted-foreground">
            {m.received}
          </Label>
          <Input
            id="quick-add-received"
            inputMode="decimal"
            autoComplete="off"
            placeholder={formatMoney(0n as Minor, toAccount.currency, locale)}
            value={received}
            onChange={(event) => {
              setReceivedText(event.target.value);
              setError(null);
            }}
            className="h-11 flex-1 text-right text-base tabular-nums"
            aria-invalid={error === "missingReceivedAmount" || error === "invalidReceivedAmount"}
            aria-describedby="quick-add-rate"
          />
          <span id="quick-add-rate" className="w-28 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
            {receivedRate
              ? format(m.rate, {
                  base: receivedRate.base,
                  quote: receivedRate.quote,
                  rate: formatRate(receivedRate.rate, locale),
                })
              : toAccount.currency}
          </span>
        </div>
      ) : null}

      {/* Middle area: chips, or one of the lists. Fixed height so the pad doesn't jump. */}
      <div className="h-[9.75rem] overflow-y-auto overscroll-contain" data-base-ui-swipe-ignore="">
        {status === "loading" ? (
          <p className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {m.loading}
          </p>
        ) : status === "error" ? (
          <div className="flex h-full flex-col items-center justify-center gap-3">
            <p className="text-sm text-muted-foreground">{m.loadFailed}</p>
            <button type="button" onClick={onRetry} className={buttonVariants({ variant: "outline", className: "h-11" })}>
              {m.retry}
            </button>
          </div>
        ) : panel === "categories" ? (
          <div className="flex flex-col gap-1">
            {back}
            <p className="px-1 text-xs font-medium text-muted-foreground">{m.allCategories}</p>
            {allOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={option.id === categoryId}
                className={LIST_ITEM}
                onClick={() => {
                  setCategoryId(option.id);
                  setPanel("main");
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        ) : panel === "accounts" ? (
          <div className="flex flex-col gap-1">
            {back}
            <p className="px-1 text-xs font-medium text-muted-foreground">{m.chooseAccount}</p>
            {data?.accounts.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={option.id === accountId}
                className={LIST_ITEM}
                onClick={() => {
                  setChosenAccountId(option.id);
                  setReceivedText(null);
                  setError(null);
                  setPanel("main");
                }}
              >
                <span
                  className="size-3 shrink-0 rounded-full"
                  style={{ backgroundColor: option.color ?? "var(--muted-foreground)" }}
                  aria-hidden
                />
                <span className="flex-1 truncate">{option.name}</span>
                <span className="text-xs text-muted-foreground">{option.currency}</span>
              </button>
            ))}
          </div>
        ) : panel === "options" ? (
          <div className="flex flex-col gap-3">
            {back}
            {/* First: on a card it's what the user most likely opened this for. */}
            {account && installments !== null ? (
              <InstallmentsField
                id="quick-add-installments"
                installments={installments}
                isInternational={isInternational}
                onInstallmentsChange={(count) => {
                  setInstallmentsChoice({ accountId: account.id, count });
                  setError(null);
                }}
                onInternationalChange={(checked) => {
                  // The default changes with it, so a pick made before goes.
                  setIsInternational(checked);
                  setInstallmentsChoice(null);
                  setError(null);
                }}
                invalid={error === "invalidInstallments"}
                messages={{ installments: m.installments, international: m.international }}
              />
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="quick-add-date">{m.date}</Label>
                <Input
                  id="quick-add-date"
                  type="date"
                  value={effectiveDate}
                  onChange={(event) => setDate(event.target.value)}
                  className="h-11 text-base"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="quick-add-note">{m.note}</Label>
                <Input
                  id="quick-add-note"
                  placeholder={m.notePlaceholder}
                  maxLength={NOTE_MAX_LENGTH}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  className="h-11 text-base"
                />
              </div>
            </div>
            {isTransfer ? null : (
              <LabelPicker
                id="quick-add-labels"
                labels={data?.labels ?? []}
                value={labels}
                onChange={(names) => {
                  setLabels(names);
                  setError(null);
                }}
                messages={messages.labels}
              />
            )}
          </div>
        ) : isTransfer ? (
          <AccountChips
            accounts={targets}
            selectedId={toAccount?.id ?? null}
            onSelect={(id) => {
              setToAccountId(id);
              setReceivedText(null);
              setError(null);
            }}
            label={m.to}
            emptyText={m.noTransferTargets}
          />
        ) : (
          <CategoryChips
            chips={chips}
            selectedId={categoryId}
            onSelect={(id) => {
              setCategoryId(id);
              setError(null);
            }}
            onMore={() => setPanel("categories")}
            moreLabel={m.more}
          />
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!account}
          onClick={() => setPanel(panel === "accounts" ? "main" : "accounts")}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-border px-3 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
        >
          <span
            className="size-3 shrink-0 rounded-full"
            style={{ backgroundColor: account?.color ?? "var(--muted-foreground)" }}
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate text-left">
            {isTransfer ? <span className="text-muted-foreground">{m.from} </span> : null}
            {account?.name ?? "…"}
          </span>
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
        <button
          type="button"
          disabled={!data}
          aria-label={installments !== null ? m.optionsCard : m.options}
          onClick={() => setPanel(panel === "options" ? "main" : "options")}
          className={`flex min-h-11 shrink-0 items-center gap-1 rounded-xl border px-3 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50 ${
            effectiveDate !== today ||
            note !== "" ||
            (!isTransfer && labels.length > 0) ||
            (installments !== null &&
              (installmentsChoice?.accountId === accountId || isInternational))
              ? "border-foreground"
              : "border-border"
          }`}
        >
          <CalendarIcon className="size-4" aria-hidden />
          {effectiveDate !== today ? effectiveDate.slice(5).split("-").reverse().join("/") : null}
        </button>
      </div>

      {error ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {messages.errors[error]}
        </p>
      ) : null}

      <NumberPad
        onKey={press}
        messages={m.keys}
        save={
          <button
            type="button"
            onClick={save}
            disabled={!canSave}
            aria-label={isPending ? m.saving : m.save}
            className="flex h-12 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-[transform,opacity] outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100"
          >
            <CheckIcon className="size-6" aria-hidden />
          </button>
        }
      />
    </div>
  );
}
