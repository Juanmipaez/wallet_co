import { defaultInstallments } from "@/lib/finance/card";
import type { CardSettings } from "@/lib/finance/engine-settings";

/** A card's starting installments (#38), plain JSON so it can reach the client. */
export type InstallmentDefaults = { local: number; international: number };

export function installmentDefaults(settings: CardSettings | null): InstallmentDefaults {
  return {
    local: defaultInstallments(settings, false),
    international: defaultInstallments(settings, true),
  };
}

/**
 * Installments the user picked, and on which account. null = follow the
 * account's default.
 */
export type InstallmentsChoice = { accountId: string; count: number } | null;

/**
 * What the installments field shows and saves: the user's pick while they stay
 * on the account they picked it for, otherwise the account's default (the
 * international one for an international purchase).
 */
export function effectiveInstallments(
  choice: InstallmentsChoice,
  accountId: string,
  defaults: InstallmentDefaults,
  isInternational: boolean,
): number {
  if (choice && choice.accountId === accountId) return choice.count;
  return isInternational ? defaults.international : defaults.local;
}
