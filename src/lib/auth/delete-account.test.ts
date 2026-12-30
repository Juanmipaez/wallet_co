import { describe, expect, it } from "vitest";

import { isDeleteConfirmation } from "@/lib/auth/delete-account";

describe("isDeleteConfirmation", () => {
  it("accepts the Spanish and English words", () => {
    expect(isDeleteConfirmation("ELIMINAR")).toBe(true);
    expect(isDeleteConfirmation("DELETE")).toBe(true);
  });

  it("ignores case and outer spaces", () => {
    expect(isDeleteConfirmation("eliminar")).toBe(true);
    expect(isDeleteConfirmation("  Eliminar ")).toBe(true);
    expect(isDeleteConfirmation("delete")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isDeleteConfirmation("")).toBe(false);
    expect(isDeleteConfirmation("ELIMINA")).toBe(false);
    expect(isDeleteConfirmation("ELIMINAR CUENTA")).toBe(false);
    expect(isDeleteConfirmation("E L I M I N A R")).toBe(false);
    expect(isDeleteConfirmation(undefined)).toBe(false);
    expect(isDeleteConfirmation(42)).toBe(false);
  });
});
