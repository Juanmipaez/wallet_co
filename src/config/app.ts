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
