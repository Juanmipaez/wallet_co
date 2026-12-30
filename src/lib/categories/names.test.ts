import { describe, expect, it } from "vitest";

import { categoryDisplayName } from "@/lib/categories/names";

describe("categoryDisplayName", () => {
  it("translates a system category that still has its seeded es-CO name", () => {
    expect(categoryDisplayName("Otros gastos", "other_expense", "en")).toBe("Other expenses");
    expect(categoryDisplayName("Rendimientos", "savings_interest", "en")).toBe("Interest earned");
    expect(categoryDisplayName("Ajustes", "adjustments_in", "en")).toBe("Adjustments");
  });

  it("treats the en default as a default too (saved from the edit form in English)", () => {
    expect(categoryDisplayName("Other expenses", "other_expense", "es-CO")).toBe("Otros gastos");
    expect(categoryDisplayName("Other expenses", "other_expense", "en")).toBe("Other expenses");
  });

  it("keeps the default name in its own locale", () => {
    expect(categoryDisplayName("Otros gastos", "other_expense", "es-CO")).toBe("Otros gastos");
  });

  it("keeps a renamed system category as the user named it", () => {
    expect(categoryDisplayName("Varios", "other_expense", "en")).toBe("Varios");
  });

  it("matches the default only for its own key", () => {
    expect(categoryDisplayName("Otros ingresos", "other_expense", "en")).toBe("Otros ingresos");
  });

  it("never touches the user's own categories", () => {
    expect(categoryDisplayName("Mercado", null, "en")).toBe("Mercado");
    expect(categoryDisplayName("Otros gastos", null, "en")).toBe("Otros gastos");
  });

  it("leaves unknown system keys and locales alone", () => {
    expect(categoryDisplayName("Algo", "future_key", "en")).toBe("Algo");
    expect(categoryDisplayName("Otros gastos", "other_expense", "fr")).toBe("Otros gastos");
  });
});
