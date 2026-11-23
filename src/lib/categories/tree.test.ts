import { describe, expect, it } from "vitest";

import { buildCategoryTree, type TreeCategory } from "@/lib/categories/tree";

function cat(id: string, name: string, parentId: string | null = null, isSystem = false) {
  return { id, name, parentId, isSystem } satisfies TreeCategory;
}

const names = (tree: ReturnType<typeof buildCategoryTree>) =>
  tree.map((node) => [node.category.name, node.children.map((child) => child.name)]);

describe("buildCategoryTree", () => {
  it("nests children under their parent", () => {
    const tree = buildCategoryTree(
      [cat("t", "Transporte"), cat("g", "Gasolina", "t"), cat("b", "Transporte público", "t")],
      "es-CO",
    );
    expect(names(tree)).toEqual([["Transporte", ["Gasolina", "Transporte público"]]]);
  });

  it("sorts by name ignoring accents and case, in the given locale", () => {
    const tree = buildCategoryTree(
      [cat("1", "salud"), cat("2", "Educación"), cat("3", "Entretenimiento"), cat("4", "Ahorro")],
      "es-CO",
    );
    expect(names(tree)).toEqual([
      ["Ahorro", []],
      ["Educación", []],
      ["Entretenimiento", []],
      ["salud", []],
    ]);
  });

  it("puts system categories last", () => {
    const tree = buildCategoryTree(
      [cat("o", "Otros gastos", null, true), cat("v", "Viajes"), cat("a", "Ajustes", null, true)],
      "es-CO",
    );
    expect(names(tree)).toEqual([
      ["Viajes", []],
      ["Ajustes", []],
      ["Otros gastos", []],
    ]);
  });

  it("shows a child whose parent isn't in the list as top-level", () => {
    const tree = buildCategoryTree([cat("g", "Gasolina", "missing-parent")], "es-CO");
    expect(names(tree)).toEqual([["Gasolina", []]]);
  });

  it("returns an empty list for no categories", () => {
    expect(buildCategoryTree([], "es-CO")).toEqual([]);
  });

  it("does not reorder the input array", () => {
    const input = [cat("b", "B"), cat("a", "A")];
    buildCategoryTree(input, "es-CO");
    expect(input.map((c) => c.id)).toEqual(["b", "a"]);
  });
});
