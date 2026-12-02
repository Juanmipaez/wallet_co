"use client";

import type { EngineFormValues } from "@/lib/accounts/schemas";

type DayCount = EngineFormValues["dayCount"];

/** 365 / 360 choice for the interest year, as two pills. */
export function DayCountField({
  name,
  label,
  hint,
  value,
  onChange,
}: {
  name: string;
  label: string;
  hint?: string;
  value: DayCount;
  onChange: (value: DayCount) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm">{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        {(["365", "360"] as const).map((option) => (
          <label
            key={option}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-input text-sm font-semibold tabular-nums transition-colors has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {option}
          </label>
        ))}
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </fieldset>
  );
}
