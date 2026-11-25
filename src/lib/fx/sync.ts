import {
  ecbUrl,
  FX_HISTORY_START,
  FX_QUOTES,
  parseEcb,
  parseTrm,
  sourceFor,
  trmUrl,
  type FxRow,
  type FxSource,
} from "./sources";

/** What the sync needs from the outside world: HTTP and the `fx_rates` table. */
export type FxSyncDeps = {
  /** GET a URL and return its parsed JSON; throws on a non-2xx status. */
  fetchJson: (url: string) => Promise<unknown>;
  /** The latest stored date for a quote, or null if it has none. */
  lastStoredDate: (quote: string) => Promise<string | null>;
  /** Insert or update rows by (date, quote). */
  upsert: (rows: FxRow[]) => Promise<void>;
};

export type FxSyncResult =
  | { source: FxSource; ok: true; from: string; rows: number }
  | { source: FxSource; ok: false; error: string };

/**
 * Fetches every source from its last stored day (or FX_HISTORY_START) up to
 * `today` and upserts the rows. Re-fetching the last stored day is on purpose:
 * it's cheap and picks up a late correction. Running it twice changes nothing.
 * A failing source doesn't stop the others.
 */
export async function syncFxRates(today: string, deps: FxSyncDeps): Promise<FxSyncResult[]> {
  const bySource = new Map<FxSource, string[]>();
  for (const quote of FX_QUOTES) {
    const source = sourceFor(quote);
    bySource.set(source, [...(bySource.get(source) ?? []), quote]);
  }

  return Promise.all(
    [...bySource].map(async ([source, quotes]): Promise<FxSyncResult> => {
      try {
        const from = await startDate(quotes, deps);
        const rows =
          source === "trm"
            ? parseTrm(await deps.fetchJson(trmUrl(from)))
            : parseEcb(await deps.fetchJson(ecbUrl(quotes, from, today)), quotes);
        if (rows.length > 0) await deps.upsert(rows);
        return { source, ok: true, from, rows: rows.length };
      } catch (error) {
        return { source, ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    }),
  );
}

/** The oldest "last stored date" among the quotes, so none of them is skipped. */
async function startDate(quotes: readonly string[], deps: FxSyncDeps): Promise<string> {
  const dates = await Promise.all(quotes.map((quote) => deps.lastStoredDate(quote)));
  if (dates.some((date) => date === null)) return FX_HISTORY_START;
  return (dates as string[]).sort()[0] ?? FX_HISTORY_START;
}
