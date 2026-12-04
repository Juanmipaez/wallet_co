import { describe, expect, it } from "vitest";

import { addDays, daysBetween, eachDay } from "./dates";

describe("addDays", () => {
  it("crosses month, year and leap-day boundaries", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2100-02-28", 1)).toBe("2100-03-01");
    expect(addDays("2000-02-28", 1)).toBe("2000-02-29");
    expect(addDays("1970-01-01", -1)).toBe("1969-12-31");
  });

  it("agrees with the calendar day by day from 1999 to 2101", () => {
    // Test-only cross-check against JS Date in UTC; the engine itself never uses Date.
    let expected = Date.UTC(1999, 0, 1);
    let day = "1999-01-01";
    while (day < "2101-01-01") {
      expected += 86_400_000;
      day = addDays(day, 1);
      expect(day).toBe(new Date(expected).toISOString().slice(0, 10));
    }
    expect(addDays("1999-01-01", 37_255)).toBe(day);
  });
});

describe("eachDay", () => {
  it("lists every day, both ends included", () => {
    expect(eachDay("2026-11-29", "2026-12-02")).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
  });

  it("gives one day when the ends are equal and none when reversed", () => {
    expect(eachDay("2026-12-02", "2026-12-02")).toEqual(["2026-12-02"]);
    expect(eachDay("2026-12-02", "2026-12-01")).toEqual([]);
  });
});

describe("daysBetween", () => {
  it("counts days from one date to a later one", () => {
    expect(daysBetween("2026-09-04", "2026-09-30")).toBe(26);
    expect(daysBetween("2026-09-30", "2026-10-31")).toBe(31);
  });

  it("is 0 for the same day and negative going back", () => {
    expect(daysBetween("2026-09-30", "2026-09-30")).toBe(0);
    expect(daysBetween("2026-10-01", "2026-09-30")).toBe(-1);
  });

  it("crosses leap days and years", () => {
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
  });
});
