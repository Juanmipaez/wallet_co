import { describe, expect, it } from "vitest";

import { isActiveTab, navKeyForPath, TABS } from "@/lib/nav";

describe("TABS", () => {
  it("lists Home · Accounts · Budget · Activity in order", () => {
    expect(TABS.map((tab) => tab.key)).toEqual(["home", "accounts", "budget", "activity"]);
  });
});

describe("isActiveTab", () => {
  it.each([
    ["/", "/", true],
    ["/accounts", "/", false],
    ["/accounts", "/accounts", true],
    ["/accounts/123", "/accounts", true],
    ["/accounts-old", "/accounts", false],
    ["/budget", "/accounts", false],
  ])("%s on tab %s → %s", (pathname, href, expected) => {
    expect(isActiveTab(pathname, href)).toBe(expected);
  });
});

describe("navKeyForPath", () => {
  it.each([
    ["/", "home"],
    ["/accounts/123", "accounts"],
    ["/budget", "budget"],
    ["/activity", "activity"],
    ["/settings", "settings"],
    ["/unknown", "home"],
  ] as const)("%s → %s", (pathname, key) => {
    expect(navKeyForPath(pathname)).toBe(key);
  });
});
