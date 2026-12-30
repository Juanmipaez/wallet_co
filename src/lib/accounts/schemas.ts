import { z } from "zod";

import { SUPPORTED_CURRENCIES, type Currency } from "@/config/app";
import { isIsoDate } from "@/lib/dates";
import {
  ACCOUNT_TYPES,
  openingBalanceFromInput,
  type AccountType,
} from "@/lib/finance/accounts";
import {
  cardSettingsSchema,
  engineKindOf,
  interestSettingsSchema,
  MAX_INSTALLMENTS,
  parseCardSettings,
  parseInterestSettings,
  type CardSettings,
  type InterestSettings,
} from "@/lib/finance/engine-settings";
import { gmfCanApply } from "@/lib/finance/gmf";
import { formatAmountInput, minor, parseAmount, toMinor, type Minor } from "@/lib/finance/money";
import { mvToEa, parsePercent } from "@/lib/finance/rates";
import type { Messages } from "@/lib/i18n";

/** Swatches offered in the account form. */
export const ACCOUNT_COLORS = [
  "#2563eb", // blue
  "#16a34a", // green
  "#9333ea", // purple
  "#dc2626", // red
  "#ea580c", // orange
  "#0891b2", // cyan
] as const;

export const ACCOUNT_NAME_MAX_LENGTH = 60;

/**
 * Any #rrggbb color, like the column check: the swatches above, or the color
 * of the institution preset the account started from (#74).
 */
export const accountColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .transform((color) => color.toLowerCase());

/** An `institution_presets.code`, same rule as the column check (#74). */
export const presetCodeSchema = z.string().regex(/^[a-z][a-z0-9_]{1,29}$/);

export type AccountErrorKey = keyof Messages["accounts"]["form"]["errors"];

const dayCountInput = z.enum(["365", "360"]);

/**
 * The engine settings part of the form, as typed. It holds the fields of every
 * engine; only the ones for the chosen type are saved (SPEC §5.3).
 */
const engineFormSchema = z.object({
  interestEnabled: z.boolean(),
  dayCount: dayCountInput,
  statementDay: z.string(),
  dueDay: z.string(),
  creditLimit: z.string(),
  defaultInstallments: z.string(),
  defaultInstallmentsInternational: z.string(),
  interestDayCount: dayCountInput,
  interestCountInclusive: z.boolean(),
  cardLast4: z.string(),
});

export type EngineFormValues = z.infer<typeof engineFormSchema>;

export const ENGINE_FORM_DEFAULTS: EngineFormValues = {
  interestEnabled: false,
  dayCount: "365",
  statementDay: "",
  dueDay: "",
  creditLimit: "",
  defaultInstallments: "1",
  defaultInstallmentsInternational: "",
  interestDayCount: "365",
  interestCountInclusive: true,
  cardLast4: "",
};

/** What gets stored in `accounts.engine_settings`. */
export type EngineSettingsJson = InterestSettings | CardSettings | Record<string, never>;

/** A whole number typed in a small field ("15"), within [min, max]; null otherwise. */
function smallInt(text: string, min: number, max: number): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= min && value <= max ? value : null;
}

type EngineResult = { ok: true; data: EngineSettingsJson } | { ok: false; error: AccountErrorKey };

function parseCardForm(engine: EngineFormValues, currency: Currency): EngineResult {
  const statementDay = smallInt(engine.statementDay, 1, 31);
  if (statementDay === null) return { ok: false, error: "invalidStatementDay" };
  const dueDay = smallInt(engine.dueDay, 1, 31);
  if (dueDay === null) return { ok: false, error: "invalidDueDay" };

  let creditLimit: Minor | undefined;
  if (engine.creditLimit.trim() !== "") {
    const parsed = parseAmount(engine.creditLimit, currency);
    if (parsed === null) return { ok: false, error: "invalidCreditLimit" };
    creditLimit = parsed;
  }

  const installments = smallInt(engine.defaultInstallments, 1, MAX_INSTALLMENTS);
  if (installments === null) return { ok: false, error: "invalidInstallments" };
  let international: number | undefined;
  if (engine.defaultInstallmentsInternational.trim() !== "") {
    const parsed = smallInt(engine.defaultInstallmentsInternational, 1, MAX_INSTALLMENTS);
    if (parsed === null) return { ok: false, error: "invalidInstallments" };
    international = parsed;
  }

  const last4 = engine.cardLast4.trim();
  if (last4 !== "" && !/^\d{4}$/.test(last4)) return { ok: false, error: "invalidLast4" };

  const settings = cardSettingsSchema.safeParse({
    statement_day: statementDay,
    due_day: dueDay,
    credit_limit_minor: creditLimit?.toString(),
    default_installments: installments,
    default_installments_international: international,
    interest_day_count: Number(engine.interestDayCount),
    interest_count_inclusive: engine.interestCountInclusive,
    card_last4: last4 === "" ? undefined : last4,
  });
  return settings.success ? { ok: true, data: settings.data } : { ok: false, error: "generic" };
}

/** The settings to store for an account type; other types' fields are dropped. */
function parseEngineForm(
  type: AccountType,
  currency: Currency,
  engine: EngineFormValues,
): EngineResult {
  switch (engineKindOf(type)) {
    case "interest": {
      const settings = interestSettingsSchema.safeParse({
        interest_enabled: engine.interestEnabled,
        day_count: Number(engine.dayCount),
      });
      return settings.success ? { ok: true, data: settings.data } : { ok: false, error: "generic" };
    }
    case "card":
      return parseCardForm(engine, currency);
    case null:
      return { ok: true, data: {} };
  }
}

/** Form values from stored settings, for the edit form. Unset fields get the defaults. */
export function engineFormValues(
  type: AccountType,
  stored: unknown,
  currency: string,
): EngineFormValues {
  const kind = engineKindOf(type);
  if (kind === "interest") {
    const settings = parseInterestSettings(stored);
    return {
      ...ENGINE_FORM_DEFAULTS,
      interestEnabled: settings.interest_enabled,
      dayCount: settings.day_count === 360 ? "360" : "365",
    };
  }
  const card = kind === "card" ? parseCardSettings(stored) : null;
  if (!card) return ENGINE_FORM_DEFAULTS;
  return {
    ...ENGINE_FORM_DEFAULTS,
    statementDay: String(card.statement_day),
    dueDay: String(card.due_day),
    creditLimit:
      card.credit_limit_minor === undefined
        ? ""
        : formatAmountInput(toMinor(card.credit_limit_minor), currency),
    defaultInstallments: String(card.default_installments),
    defaultInstallmentsInternational:
      card.default_installments_international === undefined
        ? ""
        : String(card.default_installments_international),
    interestDayCount: card.interest_day_count === 360 ? "360" : "365",
    interestCountInclusive: card.interest_count_inclusive,
    cardLast4: card.card_last4 ?? "",
  };
}

const accountFormSchema = z.object({
  name: z.string().trim().min(1).max(ACCOUNT_NAME_MAX_LENGTH),
  type: z.enum(ACCOUNT_TYPES),
  currency: z.enum(SUPPORTED_CURRENCIES),
  amount: z.string(),
  openingDate: z.string(),
  color: accountColorSchema,
  engine: engineFormSchema,
  /** "Esta cuenta cobra el 4×1000": the opposite of gmf_exempt. */
  paysGmf: z.boolean(),
  /** The preset the form was filled from, if any. Saved on create only. */
  presetCode: presetCodeSchema.nullable().default(null),
});

export type AccountFormInput = z.input<typeof accountFormSchema>;

export type AccountFormData = {
  name: string;
  type: AccountType;
  currency: Currency;
  /** Signed: negative for debts (cards, loans). */
  openingBalance: Minor;
  openingDate: string;
  /** Lower-case #rrggbb. */
  color: string;
  engineSettings: EngineSettingsJson;
  /** True unless the account can pay GMF (COP savings, checking, wallet) and the user said it does. */
  gmfExempt: boolean;
  presetCode: string | null;
};

/**
 * A balance as the user types it ("1.234.567,89", "25k"), before the debt sign
 * is applied. A leading "-" is allowed here (unlike quick-add): an overdrawn
 * account, or a card the bank owes you money on, is on the "wrong" side of zero.
 */
function parseTypedBalance(text: string, currency: string): Minor | null {
  const trimmed = text.trim();
  const negative = trimmed.startsWith("-");
  const magnitude = parseAmount(negative ? trimmed.slice(1) : trimmed, currency);
  if (magnitude === null) return null;
  return negative ? minor(-magnitude) : magnitude;
}

/** Validates the account form and turns the typed amount into a signed balance. */
export function parseAccountForm(
  input: unknown,
): { ok: true; data: AccountFormData } | { ok: false; error: AccountErrorKey } {
  const parsed = accountFormSchema.safeParse(input);
  if (!parsed.success) {
    const nameFailed = parsed.error.issues.some((issue) => issue.path[0] === "name");
    return { ok: false, error: nameFailed ? "invalidName" : "generic" };
  }
  const { name, type, currency, amount, openingDate, color, engine, paysGmf, presetCode } =
    parsed.data;

  const typed = amount.trim() === "" ? minor(0n) : parseTypedBalance(amount, currency);
  if (typed === null) return { ok: false, error: "invalidAmount" };
  if (!isIsoDate(openingDate)) return { ok: false, error: "invalidDate" };
  const engineSettings = parseEngineForm(type, currency, engine);
  if (!engineSettings.ok) return engineSettings;

  return {
    ok: true,
    data: {
      name,
      type,
      currency,
      openingBalance: openingBalanceFromInput(type, typed),
      openingDate,
      color,
      engineSettings: engineSettings.data,
      gmfExempt: !(paysGmf && gmfCanApply(type, currency)),
      presetCode,
    },
  };
}

// ---------------------------------------------------------------------------
// Reconcile (#41): the real bank balance, typed like the opening balance.
// ---------------------------------------------------------------------------

export type ReconcileErrorKey = keyof Messages["accountDetail"]["reconcile"]["errors"];

/**
 * The balance typed on the reconcile page, as the user sees it: positive
 * "what you have" or "what you owe" (`reconciledBalance` applies the sign).
 * Unlike the opening balance it can't be left empty.
 */
export function parseReconcileAmount(amount: string, currency: string): Minor | null {
  if (amount.trim() === "") return null;
  return parseTypedBalance(amount, currency);
}

// ---------------------------------------------------------------------------
// Rate form (account detail): a rate typed as E.A. or M.V., from a date on.
// ---------------------------------------------------------------------------

export type RateErrorKey = keyof Messages["accountDetail"]["rates"]["errors"];

export const RATE_BASES = ["ea", "mv"] as const;
export type RateBasis = (typeof RATE_BASES)[number];

/** Decimals of `account_rates.rate_ea` (numeric(12,8)). */
const RATE_DECIMALS = 8;

const rateFormSchema = z.object({
  rate: z.string(),
  basis: z.enum(RATE_BASES),
  effectiveFrom: z.string(),
});

export type RateFormInput = z.input<typeof rateFormSchema>;

/**
 * Validates the rate form. The rate is stored as E.A. (an M.V. rate is
 * converted), as an exact string with the column's 8 decimals.
 */
export function parseRateForm(
  input: unknown,
):
  | { ok: true; data: { rateEa: string; effectiveFrom: string } }
  | { ok: false; error: RateErrorKey } {
  const parsed = rateFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "generic" };
  const { rate, basis, effectiveFrom } = parsed.data;

  const typed = parsePercent(rate);
  if (typed === null) return { ok: false, error: "invalidRate" };
  const ea = (basis === "mv" ? mvToEa(typed) : typed).toDecimalPlaces(RATE_DECIMALS);
  // Same bounds as the column check: 0 to 100 % E.A.
  if (ea.isNegative() || ea.greaterThan(1)) return { ok: false, error: "invalidRate" };
  if (!isIsoDate(effectiveFrom)) return { ok: false, error: "invalidDate" };

  return { ok: true, data: { rateEa: ea.toFixed(RATE_DECIMALS), effectiveFrom } };
}
