import { describe, expect, it } from "vitest";

import { defaultInstallments } from "./card";
import { parseCardSettings } from "./engine-settings";

// Made-up card set up like the BBVA one in SPEC §5.3: 12 installments, 36 abroad.
const bbvaLike = parseCardSettings({
  statement_day: 30,
  due_day: 15,
  default_installments: 12,
  default_installments_international: 36,
});

describe("defaultInstallments", () => {
  it("uses the card's default for a local purchase", () => {
    expect(defaultInstallments(bbvaLike, false)).toBe(12);
  });

  it("uses the international default for an international purchase", () => {
    expect(defaultInstallments(bbvaLike, true)).toBe(36);
  });

  it("falls back to the card's default when there's no international one", () => {
    const local = parseCardSettings({ statement_day: 30, due_day: 15, default_installments: 6 });
    expect(defaultInstallments(local, true)).toBe(6);
  });

  it("is 1 for a card with only its days set (the schema's default)", () => {
    const daysOnly = parseCardSettings({ statement_day: 30, due_day: 15 });
    expect(defaultInstallments(daysOnly, false)).toBe(1);
    expect(defaultInstallments(daysOnly, true)).toBe(1);
  });

  it("is 1 for a card that isn't set up", () => {
    expect(defaultInstallments(parseCardSettings({}), false)).toBe(1);
    expect(defaultInstallments(null, true)).toBe(1);
  });
});
