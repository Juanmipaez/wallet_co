"use client";

import { DayCountField } from "@/components/accounts/day-count-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AccountErrorKey, EngineFormValues } from "@/lib/accounts/schemas";
import type { Messages } from "@/lib/i18n";

type TextKey =
  | "statementDay"
  | "dueDay"
  | "creditLimit"
  | "defaultInstallments"
  | "defaultInstallmentsInternational"
  | "cardLast4";

/** Credit card settings (SPEC §5.3): the common fields up front, the rest under "Advanced". */
export function CardSettingsFields({
  values,
  onChange,
  error,
  messages: f,
}: {
  values: EngineFormValues;
  onChange: <K extends keyof EngineFormValues>(key: K, value: EngineFormValues[K]) => void;
  error: AccountErrorKey | null;
  messages: Messages["accounts"]["form"]["card"];
}) {
  const field = (
    key: TextKey,
    label: string,
    options: {
      invalidOn: AccountErrorKey;
      inputMode: "numeric" | "decimal";
      maxLength?: number;
      hint?: string;
    },
  ) => {
    const id = `card-${key}`;
    return (
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>{label}</Label>
        <Input
          id={id}
          inputMode={options.inputMode}
          autoComplete="off"
          maxLength={options.maxLength}
          value={values[key]}
          onChange={(event) => onChange(key, event.target.value)}
          className="h-11 text-base tabular-nums"
          aria-invalid={error === options.invalidOn}
          aria-describedby={options.hint ? `${id}-hint` : undefined}
        />
        {options.hint ? (
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            {options.hint}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-2 text-sm font-medium">{f.title}</legend>
      <div className="grid grid-cols-2 items-start gap-3">
        {field("statementDay", f.statementDay, {
          invalidOn: "invalidStatementDay",
          inputMode: "numeric",
          maxLength: 2,
        })}
        {field("dueDay", f.dueDay, {
          invalidOn: "invalidDueDay",
          inputMode: "numeric",
          maxLength: 2,
          hint: f.dueDayHint,
        })}
      </div>
      {field("defaultInstallments", f.defaultInstallments, {
        invalidOn: "invalidInstallments",
        inputMode: "numeric",
        maxLength: 2,
        hint: f.defaultInstallmentsHint,
      })}
      {field("creditLimit", f.creditLimit, {
        invalidOn: "invalidCreditLimit",
        inputMode: "decimal",
      })}
      {field("cardLast4", f.last4, {
        invalidOn: "invalidLast4",
        inputMode: "numeric",
        maxLength: 4,
        hint: f.last4Hint,
      })}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm text-muted-foreground">
          {f.advanced}
        </summary>
        <div className="flex flex-col gap-4">
          {field("defaultInstallmentsInternational", f.defaultInstallmentsInternational, {
            invalidOn: "invalidInstallments",
            inputMode: "numeric",
            maxLength: 2,
          })}
          <DayCountField
            name="interest-day-count"
            label={f.interestDayCount}
            value={values.interestDayCount}
            onChange={(value) => onChange("interestDayCount", value)}
          />
          <div className="flex flex-col gap-1">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={values.interestCountInclusive}
                onChange={(event) => onChange("interestCountInclusive", event.target.checked)}
                className="size-5 accent-foreground"
                aria-describedby="card-inclusive-hint"
              />
              {f.inclusive}
            </label>
            <p id="card-inclusive-hint" className="text-xs text-muted-foreground">
              {f.inclusiveHint}
            </p>
          </div>
        </div>
      </details>
    </fieldset>
  );
}
