import { describe, expect, it } from "vitest";

import { reconcileDue, reconcileReturnPath, type ReconcileCheck } from "@/lib/accounts/reconcile-due";

const TODAY = "2026-12-09";
const TZ = "America/Bogota";

function account(id: string, over: Partial<ReconcileCheck> = {}): ReconcileCheck & { id: string } {
  return { id, archived: false, openingDate: "2026-01-01", lastReconciledAt: null, ...over };
}

const ids = (due: ReturnType<typeof reconcileDue<{ id: string } & ReconcileCheck>>) => due.map((d) => d.account.id);

describe("reconcileDue", () => {
  it("lists an account never reconciled, counted from its opening date", () => {
    const due = reconcileDue([account("a", { openingDate: "2026-10-25" })], TODAY, TZ, 30);
    expect(due).toEqual([{ account: expect.objectContaining({ id: "a" }), days: 45, reconciled: false }]);
  });

  it("is due after 31 days, not 30", () => {
    const due = reconcileDue(
      [
        account("30", { lastReconciledAt: "2026-11-09T15:00:00Z" }),
        account("31", { lastReconciledAt: "2026-11-08T15:00:00Z" }),
      ],
      TODAY,
      TZ,
      30,
    );
    expect(due).toEqual([{ account: expect.objectContaining({ id: "31" }), days: 31, reconciled: true }]);
  });

  it("reads the reconcile timestamp as a local date in the profile timezone", () => {
    // 2026-11-09 03:00 UTC is still 2026-11-08 in Bogotá (UTC−5): 31 days.
    const due = reconcileDue([account("a", { lastReconciledAt: "2026-11-09T03:00:00Z" })], TODAY, TZ, 30);
    expect(due.map((d) => d.days)).toEqual([31]);
  });

  it("uses the opening date when it's later than the last reconcile", () => {
    const due = reconcileDue(
      [
        account("recent", { openingDate: "2026-12-01", lastReconciledAt: "2026-06-01T15:00:00Z" }),
        account("old", { openingDate: "2026-10-01", lastReconciledAt: "2026-06-01T15:00:00Z" }),
      ],
      TODAY,
      TZ,
      30,
    );
    expect(due).toEqual([{ account: expect.objectContaining({ id: "old" }), days: 69, reconciled: false }]);
  });

  it("skips archived accounts", () => {
    expect(reconcileDue([account("a", { archived: true })], TODAY, TZ, 30)).toEqual([]);
  });

  it("skips an account opened in the future", () => {
    expect(reconcileDue([account("a", { openingDate: "2027-01-01" })], TODAY, TZ, 30)).toEqual([]);
  });

  it("orders the most overdue first", () => {
    const due = reconcileDue(
      [
        account("40", { openingDate: "2026-10-30" }),
        account("100", { lastReconciledAt: "2026-08-31T15:00:00Z" }),
        account("60", { openingDate: "2026-10-10" }),
        account("fresh", { openingDate: TODAY }),
      ],
      TODAY,
      TZ,
      30,
    );
    expect(ids(due)).toEqual(["100", "60", "40"]);
    expect(due.map((d) => d.days)).toEqual([100, 60, 40]);
  });
});

describe("reconcileReturnPath", () => {
  it("goes Home only when opened from there", () => {
    expect(reconcileReturnPath("abc", "home")).toBe("/");
    expect(reconcileReturnPath("abc", undefined)).toBe("/accounts/abc");
    expect(reconcileReturnPath("abc", "/evil")).toBe("/accounts/abc");
  });
});
