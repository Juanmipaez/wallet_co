import { describe, expect, it } from "vitest";

import { ecbUrl, FX_QUOTES, parseEcb, parseTrm, sourceFor, trmUrl } from "./sources";

// Payloads recorded from the real APIs on 2026-11-25 (public rates).
const TRM_PAYLOAD = [
  { valor: "3461.92", vigenciadesde: "2026-11-21T00:00:00.000", vigenciahasta: "2026-11-23T00:00:00.000" },
  { valor: "3505.92", vigenciadesde: "2026-11-24T00:00:00.000", vigenciahasta: "2026-11-24T00:00:00.000" },
  { valor: "3592.03", vigenciadesde: "2026-11-25T00:00:00.000", vigenciahasta: "2026-11-25T00:00:00.000" },
];

const ECB_PAYLOAD = [
  { date: "2026-11-20", base: "USD", quote: "EUR", rate: 0.90992 },
  { date: "2026-11-23", base: "USD", quote: "EUR", rate: 0.91416 },
  { date: "2026-11-24", base: "USD", quote: "EUR", rate: 0.91216 },
];

describe("FX_QUOTES and sourceFor", () => {
  it("keeps rates for every supported currency but USD", () => {
    expect(FX_QUOTES).toEqual(["COP", "EUR"]);
  });

  it("takes COP from the TRM and the rest from the ECB", () => {
    expect(sourceFor("COP")).toBe("trm");
    expect(sourceFor("EUR")).toBe("ecb");
  });
});

describe("trmUrl", () => {
  it("asks for rows still valid on or after the day, oldest first", () => {
    const url = new URL(trmUrl("2026-11-22"));
    expect(url.origin + url.pathname).toBe("https://www.datos.gov.co/resource/32sa-8pi3.json");
    expect(url.searchParams.get("$where")).toBe("vigenciahasta >= '2026-11-22T00:00:00'");
    expect(url.searchParams.get("$order")).toBe("vigenciadesde");
  });
});

describe("parseTrm", () => {
  it("writes one row per day each TRM is valid (weekends included)", () => {
    expect(parseTrm(TRM_PAYLOAD)).toEqual([
      { date: "2026-11-21", quote: "COP", rate_per_usd: "3461.92", source: "trm" },
      { date: "2026-11-22", quote: "COP", rate_per_usd: "3461.92", source: "trm" },
      { date: "2026-11-23", quote: "COP", rate_per_usd: "3461.92", source: "trm" },
      { date: "2026-11-24", quote: "COP", rate_per_usd: "3505.92", source: "trm" },
      { date: "2026-11-25", quote: "COP", rate_per_usd: "3592.03", source: "trm" },
    ]);
  });

  it("crosses month ends", () => {
    const rows = parseTrm([
      { valor: "4000", vigenciadesde: "2026-10-31T00:00:00.000", vigenciahasta: "2026-11-02T00:00:00.000" },
    ]);
    expect(rows.map((row) => row.date)).toEqual(["2026-10-31", "2026-11-01", "2026-11-02"]);
  });

  it("is empty for an empty response", () => {
    expect(parseTrm([])).toEqual([]);
  });

  it.each([
    ["a missing value", [{ vigenciadesde: "2026-11-25T00:00:00.000", vigenciahasta: "2026-11-25T00:00:00.000" }]],
    ["a zero rate", [{ ...TRM_PAYLOAD[2], valor: "0.00" }]],
    ["a negative rate", [{ ...TRM_PAYLOAD[2], valor: "-3592.03" }]],
    ["a number instead of text", [{ ...TRM_PAYLOAD[2], valor: 3592.03 }]],
    ["a date with a time", [{ ...TRM_PAYLOAD[2], vigenciadesde: "2026-11-25T05:00:00.000" }]],
    ["an error object", { error: true, message: "rate limited" }],
  ])("rejects %s", (_label, payload) => {
    expect(() => parseTrm(payload)).toThrow();
  });

  it("rejects a range that ends before it starts", () => {
    expect(() =>
      parseTrm([{ ...TRM_PAYLOAD[2], vigenciahasta: "2026-11-24T00:00:00.000" }]),
    ).toThrow(/ends before/);
  });
});

describe("ecbUrl", () => {
  it("asks Frankfurter for the ECB's own rates per USD", () => {
    const url = new URL(ecbUrl(["EUR"], "2026-11-20", "2026-11-25"));
    expect(url.origin + url.pathname).toBe("https://api.frankfurter.dev/v2/rates");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      from: "2026-11-20",
      to: "2026-11-25",
      base: "USD",
      quotes: "EUR",
      providers: "ECB",
    });
  });
});

describe("parseEcb", () => {
  it("keeps each published day as a decimal string", () => {
    expect(parseEcb(ECB_PAYLOAD, ["EUR"])).toEqual([
      { date: "2026-11-20", quote: "EUR", rate_per_usd: "0.90992", source: "ecb" },
      { date: "2026-11-23", quote: "EUR", rate_per_usd: "0.91416", source: "ecb" },
      { date: "2026-11-24", quote: "EUR", rate_per_usd: "0.91216", source: "ecb" },
    ]);
  });

  it("ignores quotes it didn't ask for", () => {
    const payload = [...ECB_PAYLOAD, { date: "2026-11-24", base: "USD", quote: "GBP", rate: 0.79 }];
    expect(parseEcb(payload, ["EUR"])).toHaveLength(3);
  });

  it.each([
    ["another base", [{ ...ECB_PAYLOAD[0], base: "EUR" }]],
    ["a zero rate", [{ ...ECB_PAYLOAD[0], rate: 0 }]],
    ["a rate as text", [{ ...ECB_PAYLOAD[0], rate: "0.9" }]],
    ["a bad date", [{ ...ECB_PAYLOAD[0], date: "2026-13-01" }]],
    ["an error object", { status: 422, message: "invalid currency: XXX" }],
  ])("rejects %s", (_label, payload) => {
    expect(() => parseEcb(payload, ["EUR"])).toThrow();
  });
});
