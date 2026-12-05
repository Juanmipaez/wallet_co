import { cache } from "react";

import {
  DEFAULT_CURRENCY,
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  SUPPORTED_CURRENCIES,
  type Currency,
  type Locale,
} from "@/config/app";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/db/server";
import { isLocale } from "@/lib/i18n";

export type ProfilePrefs = {
  displayName: string | null;
  baseCurrency: Currency;
  locale: Locale;
  timezone: string;
};

/**
 * The signed-in user's preferences, with SPEC defaults for anything missing.
 * Reads the session. Read once per request (React `cache`): Home's loaders
 * all need it (#57).
 */
export const getProfilePrefs = cache(async (): Promise<ProfilePrefs> => {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("display_name, base_currency, locale, timezone")
    .eq("user_id", user.id)
    .maybeSingle();

  return {
    displayName: data?.display_name ?? null,
    baseCurrency:
      SUPPORTED_CURRENCIES.find((code) => code === data?.base_currency) ?? DEFAULT_CURRENCY,
    locale: isLocale(data?.locale) ? data.locale : DEFAULT_LOCALE,
    timezone: data?.timezone ?? DEFAULT_TIMEZONE,
  };
});
