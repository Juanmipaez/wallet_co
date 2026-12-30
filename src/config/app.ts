/**
 * App-wide constants. The app name is only hard-coded here (SPEC header).
 * Defaults come from SPEC §3.1 (onboarding): COP, es-CO, America/Bogota.
 */
export const APP_NAME = "wallet_co";

export const SUPPORTED_LOCALES = ["es-CO", "en"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "es-CO";
/** Base currencies a user can pick during onboarding. */
export const SUPPORTED_CURRENCIES = ["COP", "USD", "EUR"] as const;
export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

export const DEFAULT_CURRENCY: Currency = "COP";
export const DEFAULT_TIMEZONE = "America/Bogota";

/** Home lists expected income dated up to this many days from today (#61, SPEC §8.3). */
export const EXPECTED_DUE_SOON_DAYS = 7;

/** Home asks to reconcile accounts whose last check against the bank is older than this (#63, SPEC §8.3). */
export const RECONCILE_REMINDER_DAYS = 30;

/** Home lists card purchases with at most this many installments left to bill (#64, SPEC §8.3). */
export const INSTALLMENTS_ENDING_SOON_LEFT = 2;

/**
 * Where people send privacy requests (Ley 1581: access, correct, delete).
 * Shown on /privacy and /terms (#77).
 * TODO(#77): placeholder until the owner picks the real address; replace before merging.
 */
export const LEGAL_CONTACT_EMAIL = "privacidad@wallet-co.invalid";
