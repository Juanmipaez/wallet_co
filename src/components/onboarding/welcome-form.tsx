"use client";

import { useState, useTransition } from "react";

import { completeOnboarding, type WelcomeErrorKey } from "@/app/(onboarding)/welcome/actions";
import { LanguagePicker } from "@/components/settings/language-picker";
import { DocumentLang } from "@/components/shell/document-lang";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { APP_NAME, SUPPORTED_CURRENCIES, type Currency, type Locale } from "@/config/app";
import { format, type Messages } from "@/lib/i18n";
import { NAME_MAX_LENGTH } from "@/lib/profile/schemas";

/**
 * The welcome step: language, name and base currency. Every string,
 * the heading included, switches as soon as a language is picked (#73).
 */
export function WelcomeForm({
  catalogs,
  languageNames,
  defaultLocale,
  defaultName,
  defaultCurrency,
}: {
  catalogs: Record<Locale, Messages["welcome"]>;
  languageNames: Messages["languages"];
  defaultLocale: Locale;
  defaultName: string;
  defaultCurrency: Currency;
}) {
  const [locale, setLocale] = useState<Locale>(defaultLocale);
  const m = catalogs[locale];
  const [name, setName] = useState(defaultName);
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [error, setError] = useState<WelcomeErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      // On success the action redirects to the next step, so a result only comes back on error.
      const result = await completeOnboarding({
        name,
        currency,
        locale,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (!result.ok) setError(result.error);
    });
  }

  const errorText = error ? m.errors[error] : null;

  return (
    <div className="duration-300 animate-in fade-in motion-reduce:animate-none">
      <DocumentLang locale={locale} />
      <div className="mb-8 text-center">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          {format(m.title, { app: APP_NAME })}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{m.subtitle}</p>
      </div>
      <form
        className="flex flex-col gap-6"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <LanguagePicker
          legend={m.languageLabel}
          names={languageNames}
          value={locale}
          onChange={setLocale}
        />

        <div className="flex flex-col gap-2">
          <Label htmlFor="name">{m.nameLabel}</Label>
          <Input
            id="name"
            autoComplete="given-name"
            autoCapitalize="words"
            placeholder={m.namePlaceholder}
            maxLength={NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-11 text-base"
            aria-invalid={error === "invalidName"}
            aria-describedby={errorText ? "welcome-error" : undefined}
            autoFocus
            required
          />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{m.currencyLabel}</legend>
          <div className="grid grid-cols-3 gap-2">
            {SUPPORTED_CURRENCIES.map((code) => (
              <label
                key={code}
                className="flex min-h-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-input px-2 text-center transition-colors has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
              >
                <input
                  type="radio"
                  name="currency"
                  value={code}
                  checked={currency === code}
                  onChange={() => setCurrency(code)}
                  className="sr-only"
                />
                <span className="text-sm font-semibold">{code}</span>
                <span className="text-xs text-muted-foreground">{m.currencies[code]}</span>
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{m.currencyHint}</p>
        </fieldset>

        {errorText ? (
          <p id="welcome-error" role="alert" className="text-center text-sm text-destructive">
            {errorText}
          </p>
        ) : null}

        <Button
          type="submit"
          className="h-11 w-full"
          disabled={isPending || name.trim() === ""}
        >
          {isPending ? m.saving : m.submit}
        </Button>
      </form>
    </div>
  );
}
