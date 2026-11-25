import { describe, expect, it } from "vitest";

import {
  pickAccount,
  rankCategoryChips,
  transferTargets,
  type ChipSource,
} from "@/lib/transactions/quick-add";

const cat = (id: string, name: string, extra: Partial<ChipSource> = {}): ChipSource => ({
  id,
  name,
  kind: "expense",
  isSystem: false,
  archived: false,
  ...extra,
});

describe("rankCategoryChips", () => {
  const categories = [
    cat("mercado", "Mercado"),
    cat("cafe", "Café"),
    cat("salud", "Salud"),
    cat("otros", "Otros gastos", { isSystem: true }),
    cat("viejo", "Viejo", { archived: true }),
    cat("salario", "Salario", { kind: "income" }),
  ];

  it("puts the most used first", () => {
    const usage = new Map([
      ["cafe", 12],
      ["mercado", 3],
    ]);
    expect(rankCategoryChips(categories, usage, "expense", "es-CO").map((c) => c.id)).toEqual([
      "cafe",
      "mercado",
      "salud",
      "otros",
    ]);
  });

  it("orders unused ones alphabetically, ignoring accents, with system categories last", () => {
    expect(rankCategoryChips(categories, new Map(), "expense", "es-CO").map((c) => c.id)).toEqual([
      "cafe",
      "mercado",
      "salud",
      "otros",
    ]);
  });

  it("ranks a used system category by its use, like any other", () => {
    const usage = new Map([["otros", 5]]);
    expect(rankCategoryChips(categories, usage, "expense", "es-CO")[0]?.id).toBe("otros");
  });

  it("only offers active categories of the chosen kind", () => {
    expect(rankCategoryChips(categories, new Map(), "income", "es-CO").map((c) => c.id)).toEqual([
      "salario",
    ]);
  });

  it("returns at most `limit` chips (8 by default)", () => {
    const many = Array.from({ length: 12 }, (_, i) => cat(`c${i}`, `Cat ${String(i).padStart(2, "0")}`));
    expect(rankCategoryChips(many, new Map(), "expense", "es-CO")).toHaveLength(8);
    expect(rankCategoryChips(many, new Map(), "expense", "es-CO", 3)).toHaveLength(3);
  });
});

describe("pickAccount", () => {
  const active = ["nequi", "nu", "bbva"];
  const lastByCategory = new Map([
    ["cafe", "nu"],
    ["mercado", "archived-account"],
  ]);

  it("uses the account last used with the chosen category", () => {
    expect(pickAccount({ categoryId: "cafe", lastByCategory, lastOverall: "bbva", active })).toBe(
      "nu",
    );
  });

  it("falls back to the last account used at all", () => {
    expect(pickAccount({ categoryId: "salud", lastByCategory, lastOverall: "bbva", active })).toBe(
      "bbva",
    );
    expect(pickAccount({ categoryId: null, lastByCategory, lastOverall: "bbva", active })).toBe(
      "bbva",
    );
  });

  it("skips accounts that aren't active any more", () => {
    expect(
      pickAccount({ categoryId: "mercado", lastByCategory, lastOverall: "gone", active }),
    ).toBe("nequi");
  });

  it("falls back to the first active account, or null if there are none", () => {
    expect(pickAccount({ categoryId: null, lastByCategory, lastOverall: null, active })).toBe(
      "nequi",
    );
    expect(pickAccount({ categoryId: null, lastByCategory, lastOverall: null, active: [] })).toBe(
      null,
    );
  });
});

describe("transferTargets", () => {
  const accounts = [
    { id: "nequi", currency: "COP" },
    { id: "bbva", currency: "COP" },
    { id: "wise", currency: "USD" },
    { id: "nu", currency: "COP" },
  ];

  it("offers the other accounts in the same currency, in display order", () => {
    expect(transferTargets(accounts, "nequi").map((a) => a.id)).toEqual(["bbva", "nu"]);
  });

  it("follows the currency of the source account", () => {
    expect(transferTargets(accounts, "wise")).toEqual([]);
  });

  it("offers nothing without a source account", () => {
    expect(transferTargets(accounts, null)).toEqual([]);
    expect(transferTargets(accounts, "gone")).toEqual([]);
  });
});
