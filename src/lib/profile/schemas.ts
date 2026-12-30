import { z } from "zod";

import { DEFAULT_TIMEZONE, SUPPORTED_CURRENCIES } from "@/config/app";

export const NAME_MAX_LENGTH = 50;

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The welcome step. Timezone comes from the browser, so a bad value falls back silently. */
export const onboardingSchema = z.object({
  name: z.string().trim().min(1).max(NAME_MAX_LENGTH),
  currency: z.enum(SUPPORTED_CURRENCIES),
  timezone: z
    .string()
    .refine(isValidTimeZone)
    .catch(DEFAULT_TIMEZONE),
});

export type OnboardingInput = z.input<typeof onboardingSchema>;
