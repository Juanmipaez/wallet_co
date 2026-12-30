import { z } from "zod";

import { DEFAULT_TIMEZONE, SUPPORTED_CURRENCIES } from "@/config/app";

export const NAME_MAX_LENGTH = 50;
export const INVITE_CODE_MAX_LENGTH = 32;

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * The welcome step. Timezone comes from the browser, so a bad value falls back
 * silently. The invite code is only shown to users who need one; the database
 * decides whether it's valid (redeem_invite_code), so here it's just tidied.
 */
export const onboardingSchema = z.object({
  name: z.string().trim().min(1).max(NAME_MAX_LENGTH),
  currency: z.enum(SUPPORTED_CURRENCIES),
  timezone: z
    .string()
    .refine(isValidTimeZone)
    .catch(DEFAULT_TIMEZONE),
  inviteCode: z.string().trim().toUpperCase().max(INVITE_CODE_MAX_LENGTH).default(""),
});

export type OnboardingInput = z.input<typeof onboardingSchema>;
