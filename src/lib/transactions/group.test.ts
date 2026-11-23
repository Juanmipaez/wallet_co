import { describe, expect, it } from "vitest";

import { addDays, dayLabel, groupByDay } from "@/lib/transactions/group";

const tx = (id: string, date: string, createdAt: string) => ({ id, date, createdAt });

describe("groupByDay", () => {
  it("groups by date, newest day first, newest created first within a day", () => {
    const groups = groupByDay([
      tx("a", "2026-11-20", "2026-11-20T10:00:00Z"),
      tx("b", "2026-11-21", "2026-11-21T08:00:00Z"),
      tx("c", "2026-11-20", "2026-11-20T18:00:00Z"),
      tx("d", "2026-11-21", "2026-11-21T09:00:00Z"),
    ]);
    expect(groups.map((g) => [g.date, g.items.map((i) => i.id)])).toEqual([
      ["2026-11-21", ["d", "b"]],
      ["2026-11-20", ["c", "a"]],
    ]);
  });

  it("orders by the transaction date, not when it was entered", () => {
    // Entered today for last week: it goes under last week.
    const groups = groupByDay([
      tx("late-entry", "2026-11-14", "2026-11-21T12:00:00Z"),
      tx("today", "2026-11-21", "2026-11-21T08:00:00Z"),
    ]);
    expect(groups.map((g) => g.date)).toEqual(["2026-11-21", "2026-11-14"]);
  });

  it("returns no groups for no transactions", () => {
    expect(groupByDay([])).toEqual([]);
  });

  it("does not reorder the input", () => {
    const input = [tx("a", "2026-11-20", "x"), tx("b", "2026-11-21", "x")];
    groupByDay(input);
    expect(input.map((i) => i.id)).toEqual(["a", "b"]);
  });
});

describe("addDays", () => {
  it("crosses month and year boundaries", () => {
    expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29"); // leap year
  });
});

describe("dayLabel", () => {
  const words = { today: "Hoy", yesterday: "Ayer" };
  const today = "2026-11-23";

  it("says today and yesterday", () => {
    expect(dayLabel("2026-11-23", today, "es-CO", words)).toBe("Hoy");
    expect(dayLabel("2026-11-22", today, "es-CO", words)).toBe("Ayer");
  });

  it("shows weekday, day and month for other days this year", () => {
    const label = dayLabel("2026-11-21", today, "es-CO", words);
    expect(label).toMatch(/sáb/);
    expect(label).toMatch(/21/);
    expect(label).toMatch(/nov/);
    expect(label).not.toMatch(/2026/);
  });

  it("adds the year for other years", () => {
    expect(dayLabel("2025-12-31", today, "es-CO", words)).toMatch(/2025/);
  });

  it("uses the calendar date, whatever the machine's timezone", () => {
    // 2026-11-21 is a Saturday everywhere; formatting must not shift it a day.
    expect(dayLabel("2026-11-21", today, "en", words)).toMatch(/Sat/);
  });
});
