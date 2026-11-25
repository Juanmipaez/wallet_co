import { describe, expect, it } from "vitest";

import type { FxRow } from "./sources";
import { syncFxRates, type FxSyncDeps } from "./sync";

const TRM = [
  { valor: "3505.92", vigenciadesde: "2026-11-24T00:00:00.000", vigenciahasta: "2026-11-24T00:00:00.000" },
  { valor: "3592.03", vigenciadesde: "2026-11-25T00:00:00.000", vigenciahasta: "2026-11-25T00:00:00.000" },
];
const ECB = [{ date: "2026-11-24", base: "USD", quote: "EUR", rate: 0.91216 }];

function query(url: string): Record<string, string> {
  return Object.fromEntries(new URL(url).searchParams);
}

/** An in-memory fx_rates table and fake HTTP that records the URLs it was asked for. */
function fakeDeps(
  stored: FxRow[] = [],
  responses: { trm?: unknown; ecb?: unknown } = { trm: TRM, ecb: ECB },
) {
  const table = new Map(stored.map((row) => [`${row.date} ${row.quote}`, row]));
  const urls: string[] = [];
  const deps: FxSyncDeps = {
    async fetchJson(url) {
      urls.push(url);
      const body = url.includes("datos.gov.co") ? responses.trm : responses.ecb;
      if (body instanceof Error) throw body;
      return body;
    },
    async lastStoredDate(quote) {
      const dates = [...table.values()].filter((row) => row.quote === quote).map((row) => row.date);
      return dates.sort().at(-1) ?? null;
    },
    async upsert(rows) {
      for (const row of rows) table.set(`${row.date} ${row.quote}`, row);
    },
  };
  return { deps, table, urls };
}

describe("syncFxRates", () => {
  it("fetches history from FX_HISTORY_START on the first run", async () => {
    const { deps, table, urls } = fakeDeps();
    const results = await syncFxRates("2026-11-25", deps);

    expect(results).toEqual([
      { source: "trm", ok: true, from: "2026-01-01", rows: 2 },
      { source: "ecb", ok: true, from: "2026-01-01", rows: 1 },
    ]);
    expect(urls.map(query)).toEqual([
      expect.objectContaining({ $where: "vigenciahasta >= '2026-01-01T00:00:00'" }),
      expect.objectContaining({ from: "2026-01-01", to: "2026-11-25" }),
    ]);
    expect([...table.keys()].sort()).toEqual(["2026-11-24 COP", "2026-11-24 EUR", "2026-11-25 COP"]);
  });

  it("catches up from the last stored day of each source", async () => {
    const { deps, urls } = fakeDeps([
      { date: "2026-11-20", quote: "COP", rate_per_usd: "3415.1", source: "trm" },
      { date: "2026-11-23", quote: "EUR", rate_per_usd: "0.91416", source: "ecb" },
    ]);
    await syncFxRates("2026-11-25", deps);
    expect(urls.map(query)).toEqual([
      expect.objectContaining({ $where: "vigenciahasta >= '2026-11-20T00:00:00'" }),
      expect.objectContaining({ from: "2026-11-23", to: "2026-11-25" }),
    ]);
  });

  it("is idempotent: a second run leaves the table the same", async () => {
    const { deps, table } = fakeDeps();
    await syncFxRates("2026-11-25", deps);
    const first = structuredClone([...table.entries()]);
    await syncFxRates("2026-11-25", deps);
    expect([...table.entries()]).toEqual(first);
  });

  it("keeps going when one source fails, and reports it", async () => {
    const { deps, table } = fakeDeps([], { trm: new Error("HTTP 503"), ecb: ECB });
    const results = await syncFxRates("2026-11-25", deps);
    expect(results).toEqual([
      { source: "trm", ok: false, error: "HTTP 503" },
      { source: "ecb", ok: true, from: "2026-01-01", rows: 1 },
    ]);
    expect([...table.keys()]).toEqual(["2026-11-24 EUR"]);
  });

  it("writes nothing from a malformed response", async () => {
    const { deps, table } = fakeDeps([], { trm: [{ valor: "0" }], ecb: [] });
    const results = await syncFxRates("2026-11-25", deps);
    expect(results[0]).toMatchObject({ source: "trm", ok: false });
    expect(results[1]).toEqual({ source: "ecb", ok: true, from: "2026-01-01", rows: 0 });
    expect(table.size).toBe(0);
  });
});
