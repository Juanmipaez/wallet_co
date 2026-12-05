import { describe, expect, it } from "vitest";

import { monthParam } from "@/lib/budget/month-param";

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
