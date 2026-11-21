import { describe, expect, it } from "vitest";

import { isIsoDate, todayInTimeZone } from "@/lib/dates";

describe("todayInTimeZone", () => {
  // 2026-11-21 03:30 UTC is still 2026-11-20 at 22:30 in Bogotá (UTC−5).
  const now = new Date("2026-11-21T03:30:00Z");

  it("uses the user's timezone, not UTC", () => {
    expect(todayInTimeZone(now, "America/Bogota")).toBe("2026-11-20");
    expect(todayInTimeZone(now, "UTC")).toBe("2026-11-21");
    expect(todayInTimeZone(now, "Europe/Madrid")).toBe("2026-11-21");
  });
});

describe("isIsoDate", () => {
  it.each([
    ["2026-11-20", true],
    ["2024-02-29", true],
    ["2026-02-29", false],
    ["2026-13-01", false],
    ["20-11-2026", false],
    ["", false],
  ])("%j → %s", (value, expected) => {
    expect(isIsoDate(value)).toBe(expected);
  });
});
