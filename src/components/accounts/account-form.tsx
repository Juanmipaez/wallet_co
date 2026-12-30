"use client";

import { CheckIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { createAccount, updateAccount } from "@/app/(app)/accounts/actions";
import { AccountTypeIcon } from "@/components/accounts/account-type-icon";
import { CardSettingsFields } from "@/components/accounts/card-settings-fields";
import { GmfField } from "@/components/accounts/gmf-field";
import { InterestSettingsFields } from "@/components/accounts/interest-settings-fields";
import { PresetPicker } from "@/components/accounts/preset-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SUPPORTED_CURRENCIES, type Currency } from "@/config/app";
import {
  ACCOUNT_COLORS,
  ACCOUNT_NAME_MAX_LENGTH,
  parseAccountForm,
  type AccountErrorKey,
  type EngineFormValues,
} from "@/lib/accounts/schemas";
import { ACCOUNT_TYPES, isDebtType, type AccountType } from "@/lib/finance/accounts";
import { engineKindOf } from "@/lib/finance/engine-settings";
import { gmfCanApply } from "@/lib/finance/gmf";
import { formatMoney } from "@/lib/finance/money";
import type { Messages } from "@/lib/i18n";
import { findPresetProduct, presetFormFields, type InstitutionPreset } from "@/lib/presets/schemas";

export type AccountFormDefaults = {
  name: string;
  type: AccountType;
  currency: Currency;
  /** What the user types: positive "what you have" / "what you owe". */
  amount: string;
  openingDate: string;
  /** #rrggbb: a swatch, or the color of the preset the account started from. */
  color: string;
  /** Every engine's fields; only the chosen type's are saved. */
  engine: EngineFormValues;
  /** "Esta cuenta cobra el 4×1000"; only saved for COP savings, checking and wallets. */
  paysGmf: boolean;
  /** The preset the form was filled from (#74); saved when creating only. */
  presetCode: string | null;
};

export function AccountForm({
  messages: m,
  accountId,
  defaults,
  locale,
  presets = [],
}: {
  messages: Messages["accounts"];
  /** Set when editing; omitted when creating. */
  accountId?: string;
  defaults: AccountFormDefaults;
  locale: string;
  /** Institution presets offered when creating (#74); none when editing. */
  presets?: readonly InstitutionPreset[];
}) {
  const f = m.form;
  const [values, setValues] = useState(defaults);
  const [presetChoice, setPresetChoice] = useState<{ code: string; type: AccountType } | null>(
    null,
  );
  const [error, setError] = useState<AccountErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  const set = <K extends keyof AccountFormDefaults>(key: K, value: AccountFormDefaults[K]) =>
    setValues((current) => ({ ...current, [key]: value }));
  const setEngine = <K extends keyof EngineFormValues>(key: K, value: EngineFormValues[K]) =>
    setValues((current) => ({ ...current, engine: { ...current.engine, [key]: value } }));
  const engineKind = engineKindOf(values.type);
  // A preset's color isn't one of the swatches: offer it first.
  const colors: readonly string[] = (ACCOUNT_COLORS as readonly string[]).includes(values.color)
    ? ACCOUNT_COLORS
    : [values.color, ...ACCOUNT_COLORS];

  /** Fills the form from a preset product; the amount and date stay as typed. */
  function applyPreset(choice: { preset: InstitutionPreset; type: AccountType } | null) {
    if (!choice) {
      setPresetChoice(null);
      set("presetCode", null);
      return;
    }
    const found = findPresetProduct(presets, choice.preset.code, choice.type);
    if (!found) return;
    setPresetChoice({ code: found.preset.code, type: found.product.type });
    setValues((current) => ({
      ...current,
      ...presetFormFields(found.preset, found.product, m.types),
    }));
  }

  // Live preview of what the typed amount means ("25k" → $ 25.000).
  const preview = parseAccountForm({ ...values, name: values.name || "-" });
  const previewText =
    values.amount.trim() !== "" && preview.ok
      ? formatMoney(preview.data.openingBalance, values.currency, locale)
      : null;

  function submit() {
    setError(null);
    startTransition(async () => {
      // On success the action redirects to the list; a result only comes back on error.
      const result = accountId
        ? await updateAccount(accountId, values)
        : await createAccount(values);
      if (!result.ok) setError(result.error);
    });
  }

  const errorText = error ? f.errors[error] : null;

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {!accountId && presets.length > 0 ? (
        <PresetPicker
          presets={presets}
          selected={presetChoice}
          onSelect={applyPreset}
          messages={f.preset}
          typeLabels={m.types}
        />
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="account-name">{f.name}</Label>
        <Input
          id="account-name"
          placeholder={f.namePlaceholder}
          maxLength={ACCOUNT_NAME_MAX_LENGTH}
          value={values.name}
          onChange={(event) => set("name", event.target.value)}
          className="h-11 text-base"
          aria-invalid={error === "invalidName"}
          autoFocus={!accountId}
          required
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{f.type}</legend>
        <div className="grid grid-cols-3 gap-2">
          {ACCOUNT_TYPES.map((type) => (
            <label
              key={type}
              className="flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-input px-1 text-center transition-colors has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name="type"
                value={type}
                checked={values.type === type}
                onChange={() => set("type", type)}
                className="sr-only"
              />
              <AccountTypeIcon type={type} className="size-5" />
              <span className="text-xs leading-tight">{m.types[type]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="account-amount">{isDebtType(values.type) ? f.debt : f.balance}</Label>
        <Input
          id="account-amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder={f.amountPlaceholder}
          value={values.amount}
          onChange={(event) => set("amount", event.target.value)}
          className="h-11 text-base tabular-nums"
          aria-invalid={error === "invalidAmount"}
          aria-describedby="account-amount-hint"
        />
        <p id="account-amount-hint" className="text-xs text-muted-foreground">
          {previewText ?? f.amountHint}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="account-date">{f.date}</Label>
        <Input
          id="account-date"
          type="date"
          value={values.openingDate}
          onChange={(event) => set("openingDate", event.target.value)}
          className="h-11 text-base"
          aria-invalid={error === "invalidDate"}
          required
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{f.currency}</legend>
        <div className="grid grid-cols-3 gap-2">
          {SUPPORTED_CURRENCIES.map((code) => (
            <label
              key={code}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-input text-sm font-semibold transition-colors has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name="currency"
                value={code}
                checked={values.currency === code}
                onChange={() => set("currency", code)}
                className="sr-only"
              />
              {code}
            </label>
          ))}
        </div>
      </fieldset>

      {engineKind === "interest" ? (
        <InterestSettingsFields values={values.engine} onChange={setEngine} messages={f.interest} />
      ) : null}
      {gmfCanApply(values.type, values.currency) ? (
        <GmfField
          checked={values.paysGmf}
          onChange={(checked) => set("paysGmf", checked)}
          messages={f.gmf}
        />
      ) : null}
      {engineKind === "card" ? (
        <CardSettingsFields
          values={values.engine}
          onChange={setEngine}
          error={error}
          messages={f.card}
        />
      ) : null}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{f.color}</legend>
        <div className="flex flex-wrap gap-2">
          {colors.map((color) => (
            <label
              key={color}
              className="flex size-11 cursor-pointer items-center justify-center rounded-full text-white has-focus-visible:ring-2 has-focus-visible:ring-ring/50 has-focus-visible:ring-offset-2"
              style={{ backgroundColor: color }}
            >
              <input
                type="radio"
                name="color"
                value={color}
                checked={values.color === color}
                onChange={() => set("color", color)}
                className="sr-only"
                aria-label={color}
              />
              {values.color === color ? <CheckIcon className="size-5" aria-hidden /> : null}
            </label>
          ))}
        </div>
      </fieldset>

      {errorText ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {errorText}
        </p>
      ) : null}

      <Button
        type="submit"
        className="h-11 w-full"
        disabled={isPending || values.name.trim() === ""}
      >
        {isPending ? f.saving : f.save}
      </Button>
    </form>
  );
}
