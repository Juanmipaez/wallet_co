import { describe, expect, it } from "vitest";

import { legalPath } from "@/lib/legal/paths";

describe("legalPath", () => {
  it("serves the Spanish text at the plain path", () => {
    expect(legalPath("privacy", "es-CO")).toBe("/privacy");
    expect(legalPath("terms", "es-CO")).toBe("/terms");
  });

  it("serves the English translation under /en", () => {
    expect(legalPath("privacy", "en")).toBe("/privacy/en");
    expect(legalPath("terms", "en")).toBe("/terms/en");
  });
});
