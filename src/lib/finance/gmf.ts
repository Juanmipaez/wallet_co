import type { AccountType } from "./accounts";
import { D } from "./decimal";
import { minor, minorAsDecimal, type Minor } from "./money";

/**
 * GMF, "4×1000" (SPEC §6.4): Colombia's 0,4 % tax on money leaving a bank
 * account. The database trigger `transactions_gmf` posts the fee; this module
 * holds the same rules for tests and the UI. Keep both in step.
 */

export const GMF_CURRENCY = "COP";

/** Account types that can be charged GMF; the account form offers the switch only for these. */
export const GMF_ELIGIBLE_TYPES = ["savings", "checking", "wallet"] as const satisfies readonly AccountType[];

/** Whether an account of this type and currency can be charged GMF at all. */
export function gmfCanApply(type: AccountType, currency: string): boolean {
  return currency === GMF_CURRENCY && (GMF_ELIGIBLE_TYPES as readonly string[]).includes(type);
}

/**
 * The GMF fee on an amount: −⌈0,004 · |A|⌉ in minor units, all in integers
 * (⌈4·|A| / 1000⌉ = (4·|A| + 999) / 1000).
 * UNVERIFIED: rounding up to the centavo follows SPEC §6.4; banks may round to whole pesos.
 */
export function gmfFee(amount: Minor): Minor {
  const absolute = amount < 0n ? -amount : amount;
  return minor(-((absolute * 4n + 999n) / 1000n));
}

/** How a GMF fee was worked out ("show the math", #42). */
export type GmfBreakdown = {
  /** |A|: the outflow, > 0. */
  base: Minor;
  /** 0,004. */
  rate: D;
  /** rate × base, unrounded, in minor units. */
  exact: D;
  /** −⌈exact⌉: the fee posted. */
  fee: Minor;
};

export const GMF_RATE = "0.004";

/** `gmfFee` step by step: the outflow, 0,4 %, the exact amount and the fee rounded up. */
export function gmfBreakdown(amount: Minor): GmfBreakdown {
  const base = minor(amount < 0n ? -amount : amount);
  const rate = new D(GMF_RATE);
  return { base, rate, exact: minorAsDecimal(base).times(rate), fee: gmfFee(amount) };
}

export type GmfInput = {
  kind: string;
  /** Signed minor units: negative = money out. */
  amount: Minor;
  /** The account's currency. */
  currency: string;
  gmfExempt: boolean;
};

/**
 * Whether a transaction pays GMF: an expense or the outgoing leg of a transfer,
 * from a non-exempt COP account. Adjustments, fees and other engine rows never do.
 */
export function appliesGmf(tx: GmfInput): boolean {
  return (
    !tx.gmfExempt &&
    tx.currency === GMF_CURRENCY &&
    tx.amount < 0n &&
    (tx.kind === "expense" || tx.kind === "transfer")
  );
}
