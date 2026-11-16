import { describe, expect, it } from "vitest";

import {
  DEFAULT_CURRENCY,
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  SUPPORTED_LOCALES,
} from "@/config/app";

describe("app config", () => {
  it("defaults to a supported locale", () => {
    expect(SUPPORTED_LOCALES).toContain(DEFAULT_LOCALE);
  });

  it("uses an ISO 4217 currency code", () => {
    expect(Intl.supportedValuesOf("currency")).toContain(DEFAULT_CURRENCY);
  });

  it("uses a valid IANA timezone", () => {
    expect(() =>
      new Intl.DateTimeFormat("en", { timeZone: DEFAULT_TIMEZONE }),
    ).not.toThrow();
  });
});
