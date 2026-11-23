import { describe, expect, it } from "vitest";

import { parentCandidates, toCategoryColor, toCategoryIcon } from "@/lib/categories/options";
import { CATEGORY_COLORS, type CategoryKind } from "@/lib/categories/schemas";

type Row = Parameters<typeof parentCandidates>[0][number];
const base = { kind: "expense" as CategoryKind, parentId: null, isSystem: false, archived: false };

const categories: Row[] = [
  { ...base, id: "t", name: "Transporte" },
  { ...base, id: "g", name: "Gasolina", parentId: "t" },
  { ...base, id: "o", name: "Otros gastos", isSystem: true },
  { ...base, id: "v", name: "Viajes", archived: true },
  { ...base, id: "s", name: "Salario", kind: "income" },
];

describe("parentCandidates", () => {
  it("offers active, top-level, non-system categories of both kinds", () => {
    expect(parentCandidates(categories, null)).toEqual([
      { id: "t", name: "Transporte", kind: "expense" },
      { id: "s", name: "Salario", kind: "income" },
    ]);
  });

  it("never offers a category as its own parent", () => {
    expect(parentCandidates(categories, "t").map((c) => c.id)).toEqual(["s"]);
  });
});

describe("toCategoryIcon", () => {
  it("keeps an icon the form offers", () => {
    expect(toCategoryIcon("paw-print")).toBe("paw-print");
  });

  it("falls back to tag for unknown or missing icons", () => {
    expect(toCategoryIcon("skull")).toBe("tag");
    expect(toCategoryIcon(null)).toBe("tag");
  });
});

describe("toCategoryColor", () => {
  it("keeps a color the form offers", () => {
    expect(toCategoryColor("#64748b")).toBe("#64748b");
  });

  it("falls back to the first swatch for unknown or missing colors", () => {
    expect(toCategoryColor("#000000")).toBe(CATEGORY_COLORS[0]);
    expect(toCategoryColor(null)).toBe(CATEGORY_COLORS[0]);
  });
});
