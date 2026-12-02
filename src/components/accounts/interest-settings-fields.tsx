"use client";

import { DayCountField } from "@/components/accounts/day-count-field";
import type { EngineFormValues } from "@/lib/accounts/schemas";
import type { Messages } from "@/lib/i18n";

/** Savings, checking and wallets: interest on/off, day count under "Advanced" (SPEC §5.3). */
export function InterestSettingsFields({
  values,
  onChange,
  messages: f,
}: {
  values: EngineFormValues;
  onChange: <K extends keyof EngineFormValues>(key: K, value: EngineFormValues[K]) => void;
  messages: Messages["accounts"]["form"]["interest"];
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-sm font-medium">{f.title}</legend>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={values.interestEnabled}
          onChange={(event) => onChange("interestEnabled", event.target.checked)}
          className="size-5 accent-foreground"
        />
        {f.enabled}
      </label>
      {values.interestEnabled ? (
        <>
          <p className="text-xs text-muted-foreground">{f.enabledHint}</p>
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm text-muted-foreground">
              {f.advanced}
            </summary>
            <DayCountField
              name="day-count"
              label={f.dayCount}
              hint={f.dayCountHint}
              value={values.dayCount}
              onChange={(value) => onChange("dayCount", value)}
            />
          </details>
        </>
      ) : null}
    </fieldset>
  );
}
