import { describe, expect, it } from "vitest";

import { format, formatParts, getMessages, isLocale, negotiateLocale } from "@/lib/i18n";
import { en } from "@/lib/i18n/messages/en";
import { esCO } from "@/lib/i18n/messages/es-CO";

describe("getMessages", () => {
  it("returns the catalog for a supported locale", () => {
    expect(getMessages("en")).toBe(en);
    expect(getMessages("es-CO")).toBe(esCO);
  });

  it("falls back to es-CO for unknown or missing locales", () => {
    expect(getMessages("fr")).toBe(esCO);
    expect(getMessages(null)).toBe(esCO);
    expect(getMessages()).toBe(esCO);
  });
});

describe("isLocale", () => {
  it("accepts only supported locales", () => {
    expect(isLocale("es-CO")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("es")).toBe(false);
    expect(isLocale(42)).toBe(false);
  });
});

describe("negotiateLocale", () => {
  it("falls back to es-CO with no header", () => {
    expect(negotiateLocale(null)).toBe("es-CO");
    expect(negotiateLocale("")).toBe("es-CO");
  });

  it("maps any English or Spanish variant", () => {
    expect(negotiateLocale("en-US,en;q=0.9")).toBe("en");
    expect(negotiateLocale("EN-gb")).toBe("en");
    expect(negotiateLocale("es-MX,es;q=0.9")).toBe("es-CO");
    expect(negotiateLocale("es")).toBe("es-CO");
  });

  it("skips unsupported languages for the next supported one", () => {
    expect(negotiateLocale("fr-FR,fr;q=0.9,en;q=0.5")).toBe("en");
    expect(negotiateLocale("pt-BR, es;q=0.4")).toBe("es-CO");
  });

  it("falls back to es-CO when nothing is supported", () => {
    expect(negotiateLocale("fr")).toBe("es-CO");
    expect(negotiateLocale("*")).toBe("es-CO");
    expect(negotiateLocale("english")).toBe("es-CO");
  });

  it("orders by q-value, not by position", () => {
    expect(negotiateLocale("es;q=0.5,en;q=0.8")).toBe("en");
    expect(negotiateLocale("en;q=0.1, es")).toBe("es-CO");
  });

  it("ignores languages with q=0", () => {
    expect(negotiateLocale("en;q=0, fr")).toBe("es-CO");
  });
});

describe("format", () => {
  it("replaces placeholders with values", () => {
    expect(format("Hola, {name}", { name: "Ana" })).toBe("Hola, Ana");
    expect(format("Reenviar en {seconds} s", { seconds: 42 })).toBe(
      "Reenviar en 42 s",
    );
  });

  it("leaves unknown placeholders untouched", () => {
    expect(format("{a} and {b}", { a: "x" })).toBe("x and {b}");
  });
});

describe("formatParts", () => {
  const link = (label: string) => ({ link: label });

  it("splits the template around the values", () => {
    expect(
      formatParts("Aceptas los {terms} y la {privacy}.", {
        terms: link("Términos"),
        privacy: link("Política"),
      }),
    ).toEqual(["Aceptas los ", { link: "Términos" }, " y la ", { link: "Política" }, "."]);
  });

  it("handles values at the edges and repeated placeholders", () => {
    expect(formatParts("{a}-{a}", { a: 1 })).toEqual([1, "-", 1]);
  });

  it("leaves unknown placeholders as text", () => {
    expect(formatParts("Hola {name}", {})).toEqual(["Hola ", "{name}"]);
  });

  it("returns plain text untouched", () => {
    expect(formatParts("Sin enlaces", {})).toEqual(["Sin enlaces"]);
  });
});

describe("catalogs", () => {
  const keysOf = (obj: object, prefix = ""): string[] =>
    Object.entries(obj).flatMap(([key, value]) =>
      typeof value === "object" && value !== null
        ? keysOf(value as object, `${prefix}${key}.`)
        : [`${prefix}${key}`],
    );

  it("en has exactly the same keys as es-CO", () => {
    expect(keysOf(en).sort()).toEqual(keysOf(esCO).sort());
  });

  it("uses only the placeholders the legal pages fill in", () => {
    // LegalText fills {app}, {privacy} and {terms}; anything else would show as raw text.
    const strings = (value: unknown): string[] =>
      typeof value === "string"
        ? [value]
        : Object.values(value as object).flatMap((v: unknown) => strings(v));
    for (const catalog of [esCO, en]) {
      const used = strings(catalog.legal).flatMap((text) => text.match(/\{\w+\}/g) ?? []);
      expect(new Set(used)).toEqual(new Set(["{app}", "{privacy}", "{terms}"]));
    }
  });

  it("names the system categories exactly as the signup seed does", () => {
    // Copied from seed_default_categories in
    // supabase/migrations/20261123200643_create_categories.sql: categoryDisplayName
    // only translates a system category while it has this stored name.
    expect(esCO.categories.systemNames).toEqual({
      other_expense: "Otros gastos",
      interest_fees: "Intereses y comisiones",
      adjustments_out: "Ajustes",
      other_income: "Otros ingresos",
      savings_interest: "Rendimientos",
      adjustments_in: "Ajustes",
    });
  });

  it("has no empty strings", () => {
    const allValues = (obj: object): string[] =>
      Object.values(obj).flatMap((v) =>
        typeof v === "string" ? [v] : allValues(v as object),
      );
    for (const catalog of [esCO, en]) {
      expect(allValues(catalog).filter((v) => v.trim() === "")).toEqual([]);
    }
  });
});
