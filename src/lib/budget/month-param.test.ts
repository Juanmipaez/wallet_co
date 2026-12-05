import { describe, expect, it } from "vitest";

import { monthParam, receiveReturnPath } from "@/lib/budget/month-param";

describe("monthParam", () => {
  it("keeps a valid month", () => {
    expect(monthParam("2027-01", "2026-12")).toBe("2027-01");
  });

  it("falls back on anything else", () => {
    expect(monthParam(undefined, "2026-12")).toBe("2026-12");
    expect(monthParam(["2027-01"], "2026-12")).toBe("2026-12");
    expect(monthParam("2027-13", "2026-12")).toBe("2026-12");
    expect(monthParam("/evil", "2026-12")).toBe("2026-12");
  });
});

describe("receiveReturnPath (#61)", () => {
  it("goes back Home when opened from there", () => {
    expect(receiveReturnPath("2026-12", "home")).toBe("/");
    expect(receiveReturnPath(undefined, "home")).toBe("/");
  });

  it("goes back to the Budget month otherwise", () => {
    expect(receiveReturnPath("2027-01", undefined)).toBe("/budget?month=2027-01");
    expect(receiveReturnPath("2027-01", "")).toBe("/budget?month=2027-01");
  });

  it("ignores anything it doesn't know", () => {
    expect(receiveReturnPath("2027-13", undefined)).toBe("/budget");
    expect(receiveReturnPath(["2027-01"], ["home"])).toBe("/budget");
    expect(receiveReturnPath("2027-01", "//evil.example")).toBe("/budget?month=2027-01");
    expect(receiveReturnPath("/evil", "/")).toBe("/budget");
  });
});
