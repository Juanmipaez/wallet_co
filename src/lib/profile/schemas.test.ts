import { describe, expect, it } from "vitest";

import { isValidTimeZone, onboardingSchema, updateLocaleSchema } from "@/lib/profile/schemas";

const valid = { name: "  Ana  ", currency: "COP", locale: "en", timezone: "America/Bogota" };

describe("onboardingSchema", () => {
  it("trims the name and keeps currency, locale and timezone", () => {
    expect(onboardingSchema.parse(valid)).toEqual({
      name: "Ana",
      currency: "COP",
      locale: "en",
      timezone: "America/Bogota",
    });
  });

  it.each(["", "   ", "x".repeat(51)])("rejects the name %j", (name) => {
    expect(onboardingSchema.safeParse({ ...valid, name }).success).toBe(false);
  });

  it("accepts a 50-character name", () => {
    expect(onboardingSchema.safeParse({ ...valid, name: "x".repeat(50) }).success).toBe(true);
  });

  it("accepts only supported currencies", () => {
    expect(onboardingSchema.safeParse({ ...valid, currency: "USD" }).success).toBe(true);
    expect(onboardingSchema.safeParse({ ...valid, currency: "MXN" }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, currency: "cop" }).success).toBe(false);
  });

  it("requires a supported locale", () => {
    expect(onboardingSchema.safeParse({ ...valid, locale: "es-CO" }).success).toBe(true);
    expect(onboardingSchema.safeParse({ ...valid, locale: "fr" }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, locale: undefined }).success).toBe(false);
  });

  it("falls back to America/Bogota for an invalid or missing timezone", () => {
    expect(onboardingSchema.parse({ ...valid, timezone: "Mars/Olympus" }).timezone).toBe(
      "America/Bogota",
    );
    expect(onboardingSchema.parse({ ...valid, timezone: undefined }).timezone).toBe(
      "America/Bogota",
    );
  });

  it("keeps a valid timezone from another country", () => {
    expect(onboardingSchema.parse({ ...valid, timezone: "Europe/Madrid" }).timezone).toBe(
      "Europe/Madrid",
    );
  });
});

describe("updateLocaleSchema", () => {
  it.each(["es-CO", "en"])("accepts %j", (locale) => {
    expect(updateLocaleSchema.parse({ locale })).toEqual({ locale });
  });

  it.each(["fr", "EN", "es", "", undefined, 42])("rejects %j", (locale) => {
    expect(updateLocaleSchema.safeParse({ locale }).success).toBe(false);
  });
});

describe("isValidTimeZone", () => {
  it("accepts IANA names and rejects anything else", () => {
    expect(isValidTimeZone("America/Bogota")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Bogota")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });
});
