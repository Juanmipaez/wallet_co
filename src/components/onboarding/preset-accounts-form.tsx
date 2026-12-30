"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { createPresetAccounts } from "@/app/(onboarding)/welcome/accounts/actions";
import { AccountTypeIcon } from "@/components/accounts/account-type-icon";
import { DocumentLang } from "@/components/shell/document-lang";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AccountErrorKey } from "@/lib/accounts/schemas";
import { isDebtType, type AccountType } from "@/lib/finance/accounts";
import type { Messages } from "@/lib/i18n";
import {
  parsePresetAccounts,
  presetAccountName,
  type InstitutionPreset,
  type PresetAccountChoice,
} from "@/lib/presets/schemas";

type Typed = Pick<PresetAccountChoice, "amount" | "statementDay" | "dueDay">;
type RowError = { key: string; error: AccountErrorKey };

const EMPTY: Typed = { amount: "", statementDay: "", dueDay: "" };
const rowKey = (code: string, type: AccountType) => `${code}:${type}`;

/**
 * First accounts from bank presets (#74): tick the products you have, type
 * today's balance (and a card's two days), create them all. Skippable.
 */
export function PresetAccountsForm({
  presets,
  locale,
  today,
  messages: m,
  accounts: a,
}: {
  presets: readonly InstitutionPreset[];
  locale: string;
  /** The user's today, the accounts' opening date (only used to validate here). */
  today: string;
  messages: Messages["welcomeAccounts"];
  accounts: Messages["accounts"];
}) {
  // Ticked products, in the order they were ticked.
  const [rows, setRows] = useState<Map<string, Typed>>(new Map());
  const [rowError, setRowError] = useState<RowError | null>(null);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  function toggle(key: string, checked: boolean) {
    setRows((current) => {
      const next = new Map(current);
      if (checked) next.set(key, EMPTY);
      else next.delete(key);
      return next;
    });
    if (rowError?.key === key) setRowError(null);
  }

  function type(key: string, field: keyof Typed, value: string) {
    setRows((current) =>
      new Map(current).set(key, { ...(current.get(key) ?? EMPTY), [field]: value }),
    );
  }

  // In display order, so errors and the saved accounts follow the screen.
  const choices: PresetAccountChoice[] = presets.flatMap((preset) =>
    preset.products.flatMap((product) => {
      const typed = rows.get(rowKey(preset.code, product.type));
      return typed ? [{ presetCode: preset.code, type: product.type, ...typed }] : [];
    }),
  );

  function submit() {
    setRowError(null);
    setFailed(false);
    // Same rules as the server, so a mistake shows next to its account.
    const checked = parsePresetAccounts(presets, choices, a.types, today);
    if (!checked.ok) {
      const choice = choices[checked.error.index];
      if (choice) {
        setRowError({ key: rowKey(choice.presetCode, choice.type), error: checked.error.error });
      }
      return;
    }
    startTransition(async () => {
      // On success the action redirects home; a result only comes back on error.
      const result = await createPresetAccounts({ accounts: choices });
      if (!result.ok) setFailed(true);
    });
  }

  return (
    <div className="duration-300 animate-in fade-in motion-reduce:animate-none">
      <DocumentLang locale={locale} />
      <div className="mb-8 text-center">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{m.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{m.subtitle}</p>
      </div>

      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {presets.map((preset) => (
          <fieldset key={preset.code} className="rounded-xl border border-input p-3">
            <legend className="flex items-center gap-2 px-1 text-sm font-semibold">
              <span
                className="size-3 shrink-0 rounded-full ring-1 ring-foreground/20"
                style={{ backgroundColor: preset.color }}
                aria-hidden
              />
              {preset.name}
            </legend>
            <div className="flex flex-col">
              {preset.products.map((product) => {
                const key = rowKey(preset.code, product.type);
                const typed = rows.get(key);
                const name = presetAccountName(preset, product.type, a.types);
                const error = rowError?.key === key ? rowError.error : null;
                const id = `${preset.code}-${product.type}`;
                return (
                  <div key={key} role="group" aria-label={name} className="flex flex-col gap-3">
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 has-focus-visible:ring-2 has-focus-visible:ring-ring/50">
                      <input
                        type="checkbox"
                        checked={typed !== undefined}
                        onChange={(event) => toggle(key, event.target.checked)}
                        className="size-5 accent-foreground"
                      />
                      <AccountTypeIcon
                        type={product.type}
                        className="size-5 text-muted-foreground"
                      />
                      <span className="text-sm">{a.types[product.type]}</span>
                    </label>

                    {typed ? (
                      <div className="flex flex-col gap-3 pb-3 pl-9">
                        <div className="flex flex-col gap-2">
                          <Label htmlFor={`${id}-amount`}>
                            {isDebtType(product.type) ? m.debt : m.balance}
                          </Label>
                          <Input
                            id={`${id}-amount`}
                            inputMode="decimal"
                            autoComplete="off"
                            placeholder={a.form.amountPlaceholder}
                            value={typed.amount}
                            onChange={(event) => type(key, "amount", event.target.value)}
                            className="h-11 text-base tabular-nums"
                            aria-invalid={error === "invalidAmount"}
                            aria-describedby={`${id}-amount-hint`}
                          />
                          <p id={`${id}-amount-hint`} className="text-xs text-muted-foreground">
                            {a.form.amountHint}
                          </p>
                        </div>

                        {product.type === "credit_card" ? (
                          <div className="flex flex-col gap-2">
                            <div className="grid grid-cols-2 gap-3">
                              <div className="flex flex-col gap-2">
                                <Label htmlFor={`${id}-statement`}>{m.statementDay}</Label>
                                <Input
                                  id={`${id}-statement`}
                                  inputMode="numeric"
                                  maxLength={2}
                                  value={typed.statementDay}
                                  onChange={(event) =>
                                    type(key, "statementDay", event.target.value)
                                  }
                                  className="h-11 text-base tabular-nums"
                                  aria-invalid={error === "invalidStatementDay"}
                                />
                              </div>
                              <div className="flex flex-col gap-2">
                                <Label htmlFor={`${id}-due`}>{m.dueDay}</Label>
                                <Input
                                  id={`${id}-due`}
                                  inputMode="numeric"
                                  maxLength={2}
                                  value={typed.dueDay}
                                  onChange={(event) => type(key, "dueDay", event.target.value)}
                                  className="h-11 text-base tabular-nums"
                                  aria-invalid={error === "invalidDueDay"}
                                />
                              </div>
                            </div>
                            <p className="text-xs text-muted-foreground">{m.cardHint}</p>
                          </div>
                        ) : null}

                        {error ? (
                          <p role="alert" className="text-sm text-destructive">
                            {a.form.errors[error]}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}

        <p className="text-center text-xs text-muted-foreground">{m.otherBanks}</p>

        {failed ? (
          <p role="alert" className="text-center text-sm text-destructive">
            {m.errors.generic}
          </p>
        ) : null}

        <div className="flex flex-col gap-2 pt-2">
          <Button
            type="submit"
            className="h-11 w-full"
            disabled={isPending || choices.length === 0}
          >
            {isPending ? m.saving : m.submit}
          </Button>
          <Link href="/" className={buttonVariants({ variant: "ghost", className: "h-11 w-full" })}>
            {m.skip}
          </Link>
        </div>
      </form>
    </div>
  );
}
