import { z } from "zod";

import { DEFAULT_TIMEZONE, SUPPORTED_CURRENCIES, SUPPORTED_LOCALES } from "@/config/app";

export const NAME_MAX_LENGTH = 50;

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The UI language, stored in `profiles.locale` (#73). */
export const localeSchema = z.enum(SUPPORTED_LOCALES);

/** The welcome step. Timezone comes from the browser, so a bad value falls back silently. */
export const onboardingSchema = z.object({
  name: z.string().trim().min(1).max(NAME_MAX_LENGTH),
  currency: z.enum(SUPPORTED_CURRENCIES),
  locale: localeSchema,
  timezone: z
    .string()
    .refine(isValidTimeZone)
    .catch(DEFAULT_TIMEZONE),
});

export type OnboardingInput = z.input<typeof onboardingSchema>;

/** Settings › Language. */
export const updateLocaleSchema = z.object({ locale: localeSchema });

export type UpdateLocaleInput = z.input<typeof updateLocaleSchema>;
