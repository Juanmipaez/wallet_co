import { isDebtType, type AccountType } from "./accounts";
import { minor, type Minor } from "./money";

/**
 * The real bank balance the user typed, with the sign convention applied.
 * Like the opening balance, the form asks "how much do you owe" for cards and
 * loans and "how much do you have" otherwise, always as a positive number.
 */
export function reconciledBalance(type: AccountType, typed: Minor): Minor {
  return isDebtType(type) ? minor(-typed) : typed;
}

/**
 * What reconcile posts as an adjustment (SPEC §3.1, principle 4): the real
 * balance minus the app's balance. Positive = money in, negative = out, 0 = the
 * balances already match and nothing is posted.
 */
export function reconcileDifference(type: AccountType, typed: Minor, appBalance: Minor): Minor {
  return minor(reconciledBalance(type, typed) - appBalance);
}
