import { describe, expect, it } from "vitest";

import { D } from "@/lib/finance/decimal";
import { minor, type Minor } from "@/lib/finance/money";

import type { CardPurchase } from "@/lib/finance/statement";

import { runEngines, type CardAccount, type EngineDeps, type EngineRow, type InterestAccount } from "./run";

/** 2026-12-03 00:10 in Bogotá (05:10 UTC), when Vercel Cron calls the job: yesterday is 2026-12-02. */
const NOW = new Date("2026-12-03T05:10:00Z");

/** Made-up cajita: 2.000.000 COP at 9,35 % E.A. from 2026-11-28 (SPEC §6.2 fixture). */
function cajita(overrides: Partial<InterestAccount> = {}): InterestAccount {
  return {
    id: "cajita",
    userId: "user-a",
    openingBalance: minor(200_000_000n),
    openingDate: "2026-11-28",
    engineSettings: { interest_enabled: true, day_count: 365 },
    rates: [{ rateEa: new D("0.0935"), effectiveFrom: "2026-11-28" }],
    timezone: "America/Bogota",
    interestCategoryId: "cat-interest",
    ...overrides,
  };
}

/** Made-up card set up like the BBVA one: corte 30, fecha límite 15, from 2026-09-01. */
function card(overrides: Partial<CardAccount> = {}): CardAccount {
  return {
    id: "visa",
    userId: "user-a",
    openingDate: "2026-09-01",
    engineSettings: { statement_day: 30, due_day: 15, default_installments: 12 },
    timezone: "America/Bogota",
    interestFeesCategoryId: "cat-fees",
    ...overrides,
  };
}

type Tx = {
  accountId: string;
  date: string;
  amount: Minor;
  engineKey: string | null;
  categoryId: string | null;
  kind?: EngineRow["kind"];
};

/** An in-memory transactions table with the (account, engine_key) unique rule. */
function fakeDeps(
  accounts: InterestAccount[],
  transactions: Tx[] = [],
  cards: CardAccount[] = [],
  purchases: Record<string, CardPurchase[]> = {},
) {
  const table = [...transactions];
  const deps: EngineDeps = {
    async listInterestAccounts() {
      return accounts;
    },
    async listCardAccounts() {
      return cards;
    },
    async cardActivity(accountId) {
      return {
        purchases: purchases[accountId] ?? [],
        postedKeys: table
          .filter((tx) => tx.accountId === accountId && tx.kind === "installment_interest")
          .map((tx) => tx.engineKey!),
      };
    },
    async dailyFlows(accountId) {
      const byDay = new Map<string, { flow: bigint; interest: bigint }>();
      for (const tx of table.filter((row) => row.accountId === accountId)) {
        const day = byDay.get(tx.date) ?? { flow: 0n, interest: 0n };
        if (tx.engineKey?.startsWith("interest:")) day.interest += tx.amount;
        else day.flow += tx.amount;
        byDay.set(tx.date, day);
      }
      return [...byDay]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, day]) => ({ date, flow: minor(day.flow), interest: minor(day.interest) }));
    },
    async insertEngineRows(rows: EngineRow[]) {
      for (const row of rows) {
        const exists = table.some((tx) => tx.accountId === row.accountId && tx.engineKey === row.engineKey);
        if (!exists) {
          table.push({
            accountId: row.accountId,
            date: row.date,
            amount: row.amount,
            engineKey: row.engineKey,
            categoryId: row.categoryId,
            kind: row.kind,
          });
        }
      }
    },
  };
  return { deps, table };
}

describe("runEngines", () => {
  it("posts every day from the first interest day through the user's yesterday", async () => {
    const { deps, table } = fakeDeps([cajita()]);
    const results = await runEngines(NOW, deps);
    expect(results).toEqual([{ accountId: "cajita", ok: true, through: "2026-12-02", posted: 5 }]);
    expect(table.map((tx) => [tx.date, tx.amount, tx.engineKey, tx.categoryId])).toEqual([
      ["2026-11-28", 48_983n, "interest:2026-11-28", "cat-interest"],
      ["2026-11-29", 48_996n, "interest:2026-11-29", "cat-interest"],
      ["2026-11-30", 49_007n, "interest:2026-11-30", "cat-interest"],
      ["2026-12-01", expect.any(BigInt), "interest:2026-12-01", "cat-interest"],
      ["2026-12-02", expect.any(BigInt), "interest:2026-12-02", "cat-interest"],
    ]);
  });

  it("changes nothing when it runs twice", async () => {
    const { deps, table } = fakeDeps([cajita()]);
    await runEngines(NOW, deps);
    const afterFirst = structuredClone(table);
    const second = await runEngines(NOW, deps);
    expect(second).toEqual([{ accountId: "cajita", ok: true, through: "2026-12-02", posted: 0 }]);
    expect(table).toEqual(afterFirst);
  });

  it("catches up only the days after the last posting", async () => {
    const { deps, table } = fakeDeps([cajita()]);
    await runEngines(new Date("2026-11-30T05:10:00Z"), deps); // posts 28 and 29
    expect(table).toHaveLength(2);
    const results = await runEngines(NOW, deps);
    expect(results).toEqual([{ accountId: "cajita", ok: true, through: "2026-12-02", posted: 3 }]);
    // Same rows as one run over the whole range.
    const { deps: oneRun, table: oneRunTable } = fakeDeps([cajita()]);
    await runEngines(NOW, oneRun);
    expect(table).toEqual(oneRunTable);
  });

  it("decides yesterday in each owner's timezone", async () => {
    // 05:10 UTC on 2026-12-03 is already 2026-12-03 in Madrid, but 2026-12-02 in Honolulu.
    const { deps } = fakeDeps([
      cajita({ id: "bogota" }),
      cajita({ id: "madrid", timezone: "Europe/Madrid" }),
      cajita({ id: "honolulu", timezone: "Pacific/Honolulu" }),
    ]);
    const results = await runEngines(NOW, deps);
    expect(results.map((result) => (result.ok ? [result.accountId, result.through] : null))).toEqual([
      ["bogota", "2026-12-02"],
      ["madrid", "2026-12-02"],
      ["honolulu", "2026-12-01"],
    ]);
  });

  it("counts the user's own transactions in the balance", async () => {
    const { deps, table } = fakeDeps(
      [cajita({ openingBalance: minor(0n) })],
      [{ accountId: "cajita", date: "2026-12-02", amount: minor(200_000_000n), engineKey: null, categoryId: "x" }],
    );
    await runEngines(NOW, deps);
    expect(table.filter((tx) => tx.engineKey).map((tx) => [tx.date, tx.amount])).toEqual([["2026-12-02", 48_983n]]);
  });

  it("skips accounts with interest off or unreadable settings", async () => {
    const { deps, table } = fakeDeps([
      cajita({ id: "off", engineSettings: { interest_enabled: false } }),
      cajita({ id: "empty", engineSettings: {} }),
      cajita({ id: "bad", engineSettings: { interest_enabled: "yes" } }),
    ]);
    expect(await runEngines(NOW, deps)).toEqual([]);
    expect(table).toEqual([]);
  });

  it("uses the account's day count", async () => {
    const { deps, table } = fakeDeps([
      cajita({ engineSettings: { interest_enabled: true, day_count: 360 }, openingDate: "2026-12-02" }),
    ]);
    await runEngines(NOW, deps);
    expect(table.map((tx) => tx.amount)).toEqual([49_664n]);
  });

  it("reports a failing account and still posts the others", async () => {
    const { deps, table } = fakeDeps([
      cajita({ id: "no-category", interestCategoryId: null }),
      cajita({ id: "bad-timezone", timezone: "Not/AZone" }),
      cajita({ id: "fine" }),
    ]);
    const results = await runEngines(NOW, deps);
    expect(results).toEqual([
      { accountId: "no-category", ok: false, error: "missing savings_interest category" },
      { accountId: "bad-timezone", ok: false, error: expect.any(String) },
      { accountId: "fine", ok: true, through: "2026-12-02", posted: 5 },
    ]);
    expect(new Set(table.map((tx) => tx.accountId))).toEqual(new Set(["fine"]));
  });

  it("reports an insert failure for that account", async () => {
    const { deps } = fakeDeps([cajita()]);
    deps.insertEngineRows = async () => {
      throw new Error("insert failed");
    };
    expect(await runEngines(NOW, deps)).toEqual([{ accountId: "cajita", ok: false, error: "insert failed" }]);
  });

  describe("card installment interest", () => {
    /** 120.000 COP at 12 installments, 29,21 % E.A. (made up). */
    const purchase: CardPurchase = {
      date: "2026-09-04",
      amount: minor(12_000_000n),
      installments: 12,
      rateEa: new D("0.2921"),
    };

    it("posts each statement's interest on its date, up to yesterday", async () => {
      const { deps, table } = fakeDeps([], [], [card()], { visa: [purchase] });
      const results = await runEngines(NOW, deps);
      expect(results).toEqual([{ accountId: "visa", ok: true, through: "2026-12-02", posted: 3 }]);
      expect(table.map((tx) => [tx.date, tx.engineKey, tx.kind, tx.categoryId])).toEqual([
        ["2026-09-30", "card_interest:2026-09", "installment_interest", "cat-fees"],
        ["2026-10-30", "card_interest:2026-10", "installment_interest", "cat-fees"],
        ["2026-11-30", "card_interest:2026-11", "installment_interest", "cat-fees"],
      ]);
      expect(table.every((tx) => tx.amount < 0n)).toBe(true);
    });

    it("changes nothing when it runs twice", async () => {
      const { deps, table } = fakeDeps([], [], [card()], { visa: [purchase] });
      await runEngines(NOW, deps);
      const afterFirst = structuredClone(table);
      expect(await runEngines(NOW, deps)).toEqual([{ accountId: "visa", ok: true, through: "2026-12-02", posted: 0 }]);
      expect(table).toEqual(afterFirst);
    });

    it("skips cards that aren't set up", async () => {
      const { deps, table } = fakeDeps([], [], [card({ engineSettings: {} })], { visa: [purchase] });
      expect(await runEngines(NOW, deps)).toEqual([]);
      expect(table).toEqual([]);
    });

    it("reports a card without the interest_fees category and still posts savings interest", async () => {
      const { deps, table } = fakeDeps([cajita()], [], [card({ interestFeesCategoryId: null })], { visa: [purchase] });
      const results = await runEngines(NOW, deps);
      expect(results).toEqual([
        { accountId: "cajita", ok: true, through: "2026-12-02", posted: 5 },
        { accountId: "visa", ok: false, error: "missing interest_fees category" },
      ]);
      expect(new Set(table.map((tx) => tx.accountId))).toEqual(new Set(["cajita"]));
    });
  });
});
