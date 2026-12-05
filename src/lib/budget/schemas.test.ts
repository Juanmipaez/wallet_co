import { describe, expect, it } from "vitest";

import { assignmentInputSchema, parseAssignedAmount } from "@/lib/budget/schemas";

describe("parseAssignedAmount", () => {
  it("parses amounts es-CO style", () => {
    expect(parseAssignedAmount("1.000.000", "COP")).toBe(100_000_000n);
    expect(parseAssignedAmount("250k", "COP")).toBe(25_000_000n);
  });

  it("treats a blank field as 0", () => {
    expect(parseAssignedAmount("", "COP")).toBe(0n);
    expect(parseAssignedAmount("  ", "COP")).toBe(0n);
  });

  it("rejects what isn't an amount", () => {
    expect(parseAssignedAmount("-5", "COP")).toBeNull();
    expect(parseAssignedAmount("abc", "COP")).toBeNull();
  });
});

describe("assignmentInputSchema", () => {
  const valid = { month: "2026-12", categoryId: "a4000000-0000-4000-8000-000000000001", amount: "10" };

  it("accepts a month, a category id and amount text", () => {
    expect(assignmentInputSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a bad month or id", () => {
    expect(assignmentInputSchema.safeParse({ ...valid, month: "2026-13" }).success).toBe(false);
    expect(assignmentInputSchema.safeParse({ ...valid, categoryId: "x" }).success).toBe(false);
  });
});
