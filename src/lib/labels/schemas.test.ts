import { describe, expect, it } from "vitest";

import {
  DEFAULT_LABEL_COLOR,
  labelErrorFromDb,
  labelKey,
  normalizeLabelNames,
  parseLabelForm,
  toLabelColor,
} from "@/lib/labels/schemas";

describe("labelKey", () => {
  it("ignores case and surrounding spaces", () => {
    expect(labelKey("  Viaje ")).toBe("viaje");
    expect(labelKey("CUMPLEAÑOS")).toBe(labelKey("cumpleaños"));
  });
});

describe("normalizeLabelNames", () => {
  it("trims, drops blanks and keeps the first spelling of a repeat", () => {
    expect(normalizeLabelNames([" Viaje ", "", "regalo", "VIAJE", "   ", "Regalo"])).toEqual({
      ok: true,
      names: ["Viaje", "regalo"],
    });
  });

  it("accepts no labels", () => {
    expect(normalizeLabelNames([])).toEqual({ ok: true, names: [] });
  });

  it("rejects a name longer than 30 characters", () => {
    expect(normalizeLabelNames(["x".repeat(30)])).toEqual({ ok: true, names: ["x".repeat(30)] });
    expect(normalizeLabelNames(["x".repeat(31)])).toEqual({ ok: false, error: "labelTooLong" });
  });

  it("allows at most 10 different labels", () => {
    const ten = Array.from({ length: 10 }, (_, i) => `label ${i}`);
    expect(normalizeLabelNames([...ten, "LABEL 0"])).toEqual({ ok: true, names: ten });
    expect(normalizeLabelNames([...ten, "one more"])).toEqual({
      ok: false,
      error: "tooManyLabels",
    });
  });
});

describe("parseLabelForm", () => {
  it("parses a name and a swatch, trimming the name", () => {
    expect(parseLabelForm({ name: "  Viaje  ", color: "#0d9488" })).toEqual({
      ok: true,
      data: { name: "Viaje", color: "#0d9488" },
    });
  });

  it("rejects a blank or too long name", () => {
    expect(parseLabelForm({ name: "   ", color: "#0d9488" })).toEqual({
      ok: false,
      error: "invalidName",
    });
    expect(parseLabelForm({ name: "x".repeat(31), color: "#0d9488" })).toEqual({
      ok: false,
      error: "invalidName",
    });
  });

  it("rejects a color outside the swatches", () => {
    expect(parseLabelForm({ name: "Viaje", color: "#123456" })).toEqual({
      ok: false,
      error: "generic",
    });
  });
});

describe("labelErrorFromDb", () => {
  it("maps the unique name index to duplicateName", () => {
    expect(labelErrorFromDb("23505")).toBe("duplicateName");
    expect(labelErrorFromDb("42501")).toBe("generic");
    expect(labelErrorFromDb(undefined)).toBe("generic");
  });
});

describe("toLabelColor", () => {
  it("keeps a swatch and falls back to the default for anything else", () => {
    expect(toLabelColor("#0d9488")).toBe("#0d9488");
    expect(toLabelColor(null)).toBe(DEFAULT_LABEL_COLOR);
    expect(toLabelColor("#123456")).toBe(DEFAULT_LABEL_COLOR);
  });
});
