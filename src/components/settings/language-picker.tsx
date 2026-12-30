"use client";

import { SUPPORTED_LOCALES, type Locale } from "@/config/app";
import { cn } from "@/lib/utils";

/**
 * Español / English as two radio tiles (#73). Used by the welcome step and
 * Settings. Each name is written in its own language, so it reads the same
 * whatever the current UI language is.
 */
export function LanguagePicker({
  legend,
  names,
  value,
  onChange,
  disabled = false,
  className,
}: {
  legend: string;
  names: Record<Locale, string>;
  value: Locale;
  onChange: (locale: Locale) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <fieldset className={cn("flex flex-col gap-2", className)} disabled={disabled}>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        {SUPPORTED_LOCALES.map((locale) => (
          <label
            key={locale}
            lang={locale}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-input px-2 text-center text-sm font-semibold transition-colors has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring/50 has-disabled:cursor-default has-disabled:opacity-70"
          >
            <input
              type="radio"
              name="locale"
              value={locale}
              checked={value === locale}
              onChange={() => onChange(locale)}
              className="sr-only"
            />
            {names[locale]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
