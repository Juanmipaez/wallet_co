import { describe, expect, it } from "vitest";

import { parseCardSettings } from "@/lib/finance/engine-settings";
import { effectiveInstallments, installmentDefaults } from "@/lib/transactions/installments";

const VISA = "a0000000-0000-4000-8000-000000000001";
const MASTERCARD = "a0000000-0000-4000-8000-000000000002";
const defaults = { local: 12, international: 36 };

describe("installmentDefaults", () => {
  it("reads both defaults from the card settings", () => {
    const settings = parseCardSettings({
      statement_day: 30,
      due_day: 15,
      default_installments: 12,
      default_installments_international: 36,
    });
    expect(installmentDefaults(settings)).toEqual({ local: 12, international: 36 });
  });

  it("is 1 and 1 for a card that isn't set up", () => {
    expect(installmentDefaults(null)).toEqual({ local: 1, international: 1 });
  });
});

describe("effectiveInstallments", () => {
  it("follows the account's default until the user picks", () => {
    expect(effectiveInstallments(null, VISA, defaults, false)).toBe(12);
    expect(effectiveInstallments(null, VISA, defaults, true)).toBe(36);
  });

  it("keeps the user's pick on the account they picked it for", () => {
    const choice = { accountId: VISA, count: 1 };
    expect(effectiveInstallments(choice, VISA, defaults, false)).toBe(1);
    expect(effectiveInstallments(choice, VISA, defaults, true)).toBe(1);
  });

  it("goes back to the default on another account", () => {
    const choice = { accountId: VISA, count: 1 };
    expect(effectiveInstallments(choice, MASTERCARD, { local: 6, international: 6 }, false)).toBe(6);
  });
});
