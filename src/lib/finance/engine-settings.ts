import { z } from "zod";

import type { AccountType } from "./accounts";

/**
 * `accounts.engine_settings` (SPEC §5.3): how the app simulates an account.
 * The JSON is stored in exactly the shape these schemas parse, snake_case.
 * Money and rates are strings, never JSON numbers (money is never a float).
 */

export type EngineKind = "interest" | "card";

/** Which engine simulates an account type; null = manual balance (SPEC §3.1). */
export function engineKindOf(type: AccountType): EngineKind | null {
  switch (type) {
    case "savings":
    case "checking":
    case "wallet":
      return "interest";
    case "credit_card":
      return "card";
    default:
      return null;
  }
}

export const DAY_COUNTS = [365, 360] as const;
const dayCountSchema = z.union([z.literal(365), z.literal(360)]);

export const MAX_INSTALLMENTS = 48;
const installmentsSchema = z.int().min(1).max(MAX_INSTALLMENTS);
const dayOfMonthSchema = z.int().min(1).max(31);

/** Savings, checking and wallets: daily interest from the E.A. rate (SPEC §6.2). */
export const interestSettingsSchema = z.object({
  interest_enabled: z.boolean().default(false),
  day_count: dayCountSchema.default(365),
});
export type InterestSettings = z.output<typeof interestSettingsSchema>;

export const INTEREST_SETTINGS_DEFAULTS: InterestSettings = interestSettingsSchema.parse({});

/** Credit cards (SPEC §6.3). Only the statement and due days are required. */
export const cardSettingsSchema = z.object({
  /** Día de corte; a day past the month's end means its last day. */
  statement_day: dayOfMonthSchema,
  /** Fecha límite, in the month after the statement. */
  due_day: dayOfMonthSchema,
  /** Minor units of the account's currency, as a string. */
  credit_limit_minor: z
    .string()
    .regex(/^\d{1,18}$/)
    .optional(),
  default_installments: installmentsSchema.default(1),
  default_installments_international: installmentsSchema.optional(),
  interest_day_count: dayCountSchema.default(365),
  // UNVERIFIED: counting the purchase day matches the BBVA fixture best (SPEC §6.3).
  interest_count_inclusive: z.boolean().default(true),
  /** Display only: never more than the last 4 digits (CLAUDE.md). */
  card_last4: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
});
export type CardSettings = z.output<typeof cardSettingsSchema>;

/** Defaults of the optional card fields (everything but the two days). */
export const CARD_SETTINGS_DEFAULTS = {
  default_installments: 1,
  interest_day_count: 365,
  interest_count_inclusive: true,
} as const satisfies Partial<CardSettings>;

/**
 * Reads stored interest settings. Anything invalid (an old account's `{}`, or
 * JSON written outside the app) gives the defaults: interest off.
 */
export function parseInterestSettings(json: unknown): InterestSettings {
  const parsed = interestSettingsSchema.safeParse(json ?? {});
  return parsed.success ? parsed.data : INTEREST_SETTINGS_DEFAULTS;
}

/** Reads stored card settings; null when the card isn't configured (or is invalid). */
export function parseCardSettings(json: unknown): CardSettings | null {
  const parsed = cardSettingsSchema.safeParse(json ?? {});
  return parsed.success ? parsed.data : null;
}
