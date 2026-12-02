import { describe, expect, it } from "vitest";

import {
  CARD_SETTINGS_DEFAULTS,
  INTEREST_SETTINGS_DEFAULTS,
  engineKindOf,
  parseCardSettings,
  parseInterestSettings,
} from "./engine-settings";

describe("engineKindOf", () => {
  it("gives savings, checking and wallets the interest engine", () => {
    expect(engineKindOf("savings")).toBe("interest");
    expect(engineKindOf("checking")).toBe("interest");
    expect(engineKindOf("wallet")).toBe("interest");
  });

  it("gives credit cards the card engine", () => {
    expect(engineKindOf("credit_card")).toBe("card");
  });

  it("leaves the manual-balance types without an engine (SPEC §3.1)", () => {
    for (const type of ["cash", "loan", "cdt", "investment", "other"] as const) {
      expect(engineKindOf(type)).toBeNull();
    }
  });
});

describe("parseInterestSettings", () => {
  it("reads the stored settings", () => {
    expect(parseInterestSettings({ interest_enabled: true, day_count: 360 })).toEqual({
      interest_enabled: true,
      day_count: 360,
    });
  });

  it("fills in defaults: an account created before M2 stores {} and earns nothing", () => {
    expect(parseInterestSettings({})).toEqual(INTEREST_SETTINGS_DEFAULTS);
    expect(INTEREST_SETTINGS_DEFAULTS).toEqual({ interest_enabled: false, day_count: 365 });
  });

  it("falls back to the defaults on anything invalid, so the engine never posts from garbage", () => {
    expect(parseInterestSettings({ interest_enabled: "yes" })).toEqual(INTEREST_SETTINGS_DEFAULTS);
    expect(parseInterestSettings({ interest_enabled: true, day_count: 366 })).toEqual(
      INTEREST_SETTINGS_DEFAULTS,
    );
    expect(parseInterestSettings(null)).toEqual(INTEREST_SETTINGS_DEFAULTS);
  });

  it("drops keys the app no longer uses", () => {
    expect(parseInterestSettings({ interest_enabled: true, payout: "monthly" })).toEqual({
      interest_enabled: true,
      day_count: 365,
    });
  });
});

describe("parseCardSettings", () => {
  const bbva = {
    statement_day: 30,
    due_day: 15,
    credit_limit_minor: "500000000",
    default_installments: 12,
    default_installments_international: 36,
    card_last4: "1234",
  };

  it("reads a configured card and fills in the defaults", () => {
    expect(parseCardSettings(bbva)).toEqual({
      ...bbva,
      interest_day_count: 365,
      interest_count_inclusive: true,
    });
  });

  it("needs only the statement and due days", () => {
    expect(parseCardSettings({ statement_day: 30, due_day: 15 })).toEqual({
      statement_day: 30,
      due_day: 15,
      ...CARD_SETTINGS_DEFAULTS,
    });
  });

  it("is null for a card that isn't configured yet", () => {
    expect(parseCardSettings({})).toBeNull();
    expect(parseCardSettings({ statement_day: 30 })).toBeNull();
  });

  it("rejects days outside 1–31", () => {
    expect(parseCardSettings({ ...bbva, statement_day: 0 })).toBeNull();
    expect(parseCardSettings({ ...bbva, due_day: 32 })).toBeNull();
    expect(parseCardSettings({ ...bbva, due_day: 15.5 })).toBeNull();
  });

  it("allows 1 to 48 installments (SPEC §5.2 card_purchases)", () => {
    expect(parseCardSettings({ ...bbva, default_installments: 48 })).not.toBeNull();
    expect(parseCardSettings({ ...bbva, default_installments: 0 })).toBeNull();
    expect(parseCardSettings({ ...bbva, default_installments_international: 49 })).toBeNull();
  });

  it("keeps the credit limit as a string of minor units, never a JSON number", () => {
    expect(parseCardSettings({ ...bbva, credit_limit_minor: 500000000 })).toBeNull();
    expect(parseCardSettings({ ...bbva, credit_limit_minor: "-5" })).toBeNull();
    expect(parseCardSettings({ ...bbva, credit_limit_minor: "5.5" })).toBeNull();
  });

  it("stores at most the last 4 digits of the card (CLAUDE.md)", () => {
    expect(parseCardSettings({ ...bbva, card_last4: "12345" })).toBeNull();
    expect(parseCardSettings({ ...bbva, card_last4: "12a4" })).toBeNull();
  });
});
