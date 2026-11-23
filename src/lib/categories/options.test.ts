import { describe, expect, it } from "vitest";

import {
  categorySelectOptions,
  parentCandidates,
  toCategoryColor,
  toCategoryIcon,
} from "@/lib/categories/options";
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

describe("categorySelectOptions", () => {
  const rows: Row[] = [
    { ...base, id: "t", name: "Transporte" },
    { ...base, id: "g", name: "Gasolina", parentId: "t" },
    { ...base, id: "b", name: "Bus", parentId: "t", archived: true },
    { ...base, id: "o", name: "Otros gastos", isSystem: true },
    { ...base, id: "m", name: "Mercado" },
    { ...base, id: "s", name: "Salario", kind: "income" },
  ];

  it("lists active categories in tree order with parent › child labels", () => {
    expect(categorySelectOptions(rows, "es-CO")).toEqual([
      { id: "m", label: "Mercado", kind: "expense" },
      { id: "s", label: "Salario", kind: "income" },
      { id: "t", label: "Transporte", kind: "expense" },
      { id: "g", label: "Transporte › Gasolina", kind: "expense" },
      { id: "o", label: "Otros gastos", kind: "expense" },
    ]);
  });

  it("keeps the archived category an edited transaction already uses", () => {
    const options = categorySelectOptions(rows, "es-CO", "b");
    expect(options).toContainEqual({ id: "b", label: "Transporte › Bus", kind: "expense" });
  });

  it("labels a kept child whose parent is archived with the parent's name", () => {
    const archivedParent: Row[] = [
      { ...base, id: "t", name: "Transporte", archived: true },
      { ...base, id: "g", name: "Gasolina", parentId: "t", archived: true },
    ];
    expect(categorySelectOptions(archivedParent, "es-CO", "g")).toEqual([
      { id: "g", label: "Transporte › Gasolina", kind: "expense" },
    ]);
  });
});
