"use client";

import { useState, useTransition } from "react";

import { completeOnboarding, type WelcomeErrorKey } from "@/app/(onboarding)/welcome/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SUPPORTED_CURRENCIES, type Currency } from "@/config/app";
import type { Messages } from "@/lib/i18n";
import { INVITE_CODE_MAX_LENGTH, NAME_MAX_LENGTH } from "@/lib/profile/schemas";

const CODE_ERRORS: ReadonlySet<WelcomeErrorKey> = new Set([
  "invalidCode",
  "codeExpired",
  "codeUsedUp",
]);

export function WelcomeForm({
  messages: m,
  defaultName,
  defaultCurrency,
  needsInviteCode,
}: {
  messages: Messages["welcome"];
  defaultName: string;
  defaultCurrency: Currency;
  needsInviteCode: boolean;
}) {
  const [inviteCode, setInviteCode] = useState("");
  const [name, setName] = useState(defaultName);
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [error, setError] = useState<WelcomeErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      // On success the action redirects home, so a result only comes back on error.
      const result = await completeOnboarding({
        name,
        currency,
        inviteCode,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (!result.ok) setError(result.error);
    });
  }

  const errorText = error ? m.errors[error] : null;
  const codeMissing = needsInviteCode && inviteCode.trim() === "";

  return (
    <form
      className="flex flex-col gap-6 duration-300 animate-in fade-in motion-reduce:animate-none"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {needsInviteCode ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="invite-code">{m.codeLabel}</Label>
          <Input
            id="invite-code"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder={m.codePlaceholder}
            maxLength={INVITE_CODE_MAX_LENGTH}
            value={inviteCode}
            onChange={(event) => setInviteCode(event.target.value)}
            className="h-11 text-base uppercase placeholder:normal-case"
            aria-invalid={error !== null && CODE_ERRORS.has(error)}
            aria-describedby={errorText ? "invite-code-hint welcome-error" : "invite-code-hint"}
            autoFocus
            required
          />
          <p id="invite-code-hint" className="text-xs text-muted-foreground">
            {m.codeHint}
          </p>
        </div>
      ) : null}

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
          autoFocus={!needsInviteCode}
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
        disabled={isPending || name.trim() === "" || codeMissing}
      >
        {isPending ? m.saving : m.submit}
      </Button>
    </form>
  );
}
