import { describe, expect, it } from "vitest";

import {
  categoryErrorFromDb,
  isCategoryKind,
  parseCategoryForm,
} from "@/lib/categories/schemas";

const PARENT_ID = "3f0c9a52-6a0e-4c56-9d2b-0b6a1f0f7c11";

const valid = {
  name: "  Mascotas  ",
  kind: "expense",
  parentId: "",
  icon: "paw-print",
  color: "#ca8a04",
  isFixed: false,
};

describe("parseCategoryForm", () => {
  it("parses a top-level expense category and trims the name", () => {
    expect(parseCategoryForm(valid)).toEqual({
      ok: true,
      data: {
        name: "Mascotas",
        kind: "expense",
        parentId: null,
        icon: "paw-print",
        color: "#ca8a04",
        isFixed: false,
      },
    });
  });

  it("keeps the parent id for a subcategory", () => {
    const result = parseCategoryForm({ ...valid, name: "Veterinario", parentId: PARENT_ID });
    expect(result.ok && result.data.parentId).toBe(PARENT_ID);
  });

  it("keeps the fixed flag on expenses", () => {
    const result = parseCategoryForm({ ...valid, isFixed: true });
    expect(result.ok && result.data.isFixed).toBe(true);
  });

  it("never marks an income category as fixed", () => {
    const result = parseCategoryForm({ ...valid, kind: "income", isFixed: true });
    expect(result.ok && result.data.isFixed).toBe(false);
  });

  it("rejects a blank or too long name with invalidName", () => {
    expect(parseCategoryForm({ ...valid, name: "   " })).toEqual({
      ok: false,
      error: "invalidName",
    });
    expect(parseCategoryForm({ ...valid, name: "x".repeat(41) })).toEqual({
      ok: false,
      error: "invalidName",
    });
  });

  it("accepts a 40-character name", () => {
    expect(parseCategoryForm({ ...valid, name: "x".repeat(40) }).ok).toBe(true);
  });

  it.each([
    ["an unknown kind", { kind: "transfer" }],
    ["a parent id that isn't a uuid", { parentId: "abc" }],
    ["an icon outside the list", { icon: "skull" }],
    ["a color outside the swatches", { color: "#000000" }],
    ["a missing fixed flag", { isFixed: undefined }],
  ])("rejects %s with generic", (_label, patch) => {
    expect(parseCategoryForm({ ...valid, ...patch })).toEqual({ ok: false, error: "generic" });
  });
});

describe("categoryErrorFromDb", () => {
  it("maps a unique violation to duplicateName", () => {
    expect(categoryErrorFromDb("23505")).toBe("duplicateName");
  });

  it("maps a check violation from the shape trigger to invalidParent", () => {
    expect(categoryErrorFromDb("23514")).toBe("invalidParent");
  });

  it("maps anything else to generic", () => {
    expect(categoryErrorFromDb("42501")).toBe("generic");
    expect(categoryErrorFromDb(undefined)).toBe("generic");
  });
});

describe("isCategoryKind", () => {
  it("accepts expense and income only", () => {
    expect(isCategoryKind("expense")).toBe(true);
    expect(isCategoryKind("income")).toBe(true);
    expect(isCategoryKind("transfer")).toBe(false);
    expect(isCategoryKind(undefined)).toBe(false);
  });
});
