import { describe, expect, it } from "vitest";

import { isValidTimeZone, onboardingSchema } from "@/lib/profile/schemas";

const valid = { name: "  Ana  ", currency: "COP", timezone: "America/Bogota" };

describe("onboardingSchema", () => {
  it("trims the name and keeps currency and timezone", () => {
    expect(onboardingSchema.parse(valid)).toEqual({
      name: "Ana",
      currency: "COP",
      timezone: "America/Bogota",
      inviteCode: "",
    });
  });

  it("trims and uppercases the invite code", () => {
    expect(onboardingSchema.parse({ ...valid, inviteCode: "  wallet-dev " }).inviteCode).toBe(
      "WALLET-DEV",
    );
  });

  it("rejects an invite code longer than 32 characters", () => {
    expect(onboardingSchema.safeParse({ ...valid, inviteCode: "X".repeat(33) }).success).toBe(
      false,
    );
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

describe("isValidTimeZone", () => {
  it("accepts IANA names and rejects anything else", () => {
    expect(isValidTimeZone("America/Bogota")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Bogota")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });
});
