"use client";

import { useOptimistic, useState, useTransition } from "react";

import { updateLocale, type LanguageErrorKey } from "@/app/(app)/settings/actions";
import { LanguagePicker } from "@/components/settings/language-picker";
import type { Locale } from "@/config/app";
import type { Messages } from "@/lib/i18n";

/**
 * Settings › Language (#73). A tap saves at once: the action refreshes the
 * router, so the whole app re-renders in the new language. The tapped option
 * shows as selected meanwhile, and goes back if saving fails.
 */
export function LanguageSection({
  messages: m,
  names,
  locale,
}: {
  messages: Messages["settings"]["language"];
  names: Messages["languages"];
  locale: Locale;
}) {
  const [shown, setShown] = useOptimistic(locale);
  const [error, setError] = useState<LanguageErrorKey | null>(null);
  const [isPending, startTransition] = useTransition();

  function choose(next: Locale) {
    if (next === locale) return;
    setError(null);
    startTransition(async () => {
      setShown(next);
      const result = await updateLocale({ locale: next });
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <section className="flex flex-col gap-2 rounded-xl border border-border p-4">
      <LanguagePicker
        legend={m.title}
        names={names}
        value={shown}
        onChange={choose}
        disabled={isPending}
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {m.errors[error]}
        </p>
      ) : null}
    </section>
  );
}
