import { describe, expect, it } from "vitest";

import { sortByName } from "@/lib/labels/sort";

describe("sortByName", () => {
  it("sorts ignoring case and accents, without changing the input", () => {
    const input = [{ name: "viaje" }, { name: "Éxito" }, { name: "Regalo" }, { name: "ahorro" }];
    expect(sortByName(input, "es-CO").map((item) => item.name)).toEqual([
      "ahorro",
      "Éxito",
      "Regalo",
      "viaje",
    ]);
    expect(input[0]?.name).toBe("viaje");
  });
});
