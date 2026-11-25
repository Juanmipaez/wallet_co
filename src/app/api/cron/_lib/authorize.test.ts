import { describe, expect, it } from "vitest";

import { isAuthorizedCron } from "./authorize";

const SECRET = "a".repeat(32);

describe("isAuthorizedCron", () => {
  it("accepts the exact bearer token", () => {
    expect(isAuthorizedCron(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it.each([
    ["no header", null],
    ["an empty header", ""],
    ["the secret without Bearer", SECRET],
    ["another token", `Bearer ${"b".repeat(32)}`],
    ["a prefix of the token", `Bearer ${SECRET.slice(0, 31)}`],
    ["the wrong scheme", `Basic ${SECRET}`],
  ])("rejects %s", (_label, header) => {
    expect(isAuthorizedCron(header, SECRET)).toBe(false);
  });

  it("fails closed when CRON_SECRET is missing or too short", () => {
    expect(isAuthorizedCron("Bearer undefined", undefined)).toBe(false);
    expect(isAuthorizedCron("Bearer ", "")).toBe(false);
    expect(isAuthorizedCron("Bearer short", "short")).toBe(false);
  });
});
