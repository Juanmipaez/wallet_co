import { headers } from "next/headers";

import { WelcomeForm } from "@/components/onboarding/welcome-form";
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCIES,
  SUPPORTED_LOCALES,
  type Currency,
  type Locale,
} from "@/config/app";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";
import { getMessages, negotiateLocale, type Messages } from "@/lib/i18n";

function asCurrency(value: string | null | undefined): Currency {
  return SUPPORTED_CURRENCIES.find((code) => code === value) ?? DEFAULT_CURRENCY;
}

/**
 * Pre-fills the welcome form from the profile (e.g. a name from Google) and
 * starts in the browser's language (#73). The client gets the welcome text
 * of every locale (a few strings), so switching language here is instant.
 * Reads the session and the request headers: render inside <Suspense>.
 */
export async function WelcomeFormLoader() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const [{ data: profile }, requestHeaders] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, base_currency")
      .eq("user_id", user.id)
      .single(),
    headers(),
  ]);

  const catalogs = Object.fromEntries(
    SUPPORTED_LOCALES.map((locale) => [locale, getMessages(locale).welcome]),
  ) as Record<Locale, Messages["welcome"]>;

  return (
    <WelcomeForm
      catalogs={catalogs}
      languageNames={getMessages().languages}
      defaultLocale={negotiateLocale(requestHeaders.get("accept-language"))}
      defaultName={profile?.display_name ?? ""}
      defaultCurrency={asCurrency(profile?.base_currency)}
    />
  );
}
