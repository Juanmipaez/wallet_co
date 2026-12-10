import { FROM_HOME } from "@/lib/budget/month-param";
import { todayInTimeZone } from "@/lib/dates";
import { daysBetween } from "@/lib/finance/dates";

/** What reconcileDue reads from an account. */
export type ReconcileCheck = {
  archived: boolean;
  /** Local date the opening balance was typed "as of" (YYYY-MM-DD). */
  openingDate: string;
  /** ISO timestamp of the last reconcile, or null if never. */
  lastReconciledAt: string | null;
};

export type ReconcileDue<T> = {
  account: T;
  /** Days since the last check against the bank. */
  days: number;
  /** True when the last check was a reconcile; false when it's the opening date. */
  reconciled: boolean;
};

/**
 * Accounts to remind about reconciling (#63, SPEC §8.3): active accounts
 * whose last check against the bank (the later of the last reconcile, as a
 * local date in `timeZone`, and the opening date) is more than `days` days
 * before `today`. Most overdue first.
 */
export function reconcileDue<T extends ReconcileCheck>(
  accounts: readonly T[],
  today: string,
  timeZone: string,
  days: number,
): ReconcileDue<T>[] {
  const due: ReconcileDue<T>[] = [];
  for (const account of accounts) {
    if (account.archived) continue;
    const reconciledOn =
      account.lastReconciledAt === null ? null : todayInTimeZone(new Date(account.lastReconciledAt), timeZone);
    const reconciled = reconciledOn !== null && reconciledOn >= account.openingDate;
    const since = daysBetween(reconciled ? reconciledOn : account.openingDate, today);
    if (since > days) due.push({ account, days: since, reconciled });
  }
  return due.sort((a, b) => b.days - a.days);
}

/** Where reconciling goes back to: Home when opened with `?from=home` (#63), else the account. */
export function reconcileReturnPath(accountId: string, from: unknown): string {
  return from === FROM_HOME ? "/" : `/accounts/${accountId}`;
}
