import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { AccountRow } from "@/components/accounts/account-row";
import { buttonVariants } from "@/components/ui/button";
import { todayInTimeZone } from "@/lib/dates";
import { listAccounts } from "@/lib/db/accounts";
import { getRatesOn } from "@/lib/db/fx";
import { getProfilePrefs } from "@/lib/db/profile";
import { accountsTotal } from "@/lib/finance/accounts";
import type { FxRates } from "@/lib/finance/fx";
import { formatMoney } from "@/lib/finance/money";
import { formatCurrencyList, formatRateDate, totalNotes } from "@/lib/fx/notes";
import { format, type Messages } from "@/lib/i18n";

/** Total + active accounts + archived accounts. Reads the session: render inside <Suspense>. */
export async function AccountsOverview({ messages: m }: { messages: Messages["accounts"] }) {
  const [accounts, prefs] = await Promise.all([listAccounts(), getProfilePrefs()]);
  const active = accounts.filter((account) => !account.archived);
  const archived = accounts.filter((account) => account.archived);

  // Net worth converts at today's rate (SPEC §7), "today" in the user's timezone.
  const today = todayInTimeZone(new Date(), prefs.timezone);
  const needsRates = active.some((account) => account.currency !== prefs.baseCurrency);
  const rates: FxRates = needsRates ? await getRatesOn(today) : new Map();
  const accountsSum = accountsTotal(active, prefs.baseCurrency, rates);
  const { total } = accountsSum;
  const notes = totalNotes(accountsSum, today);
  const currencies = (codes: readonly string[]) => formatCurrencyList(codes, prefs.locale);
  const rateDate = (date: string) => formatRateDate(date, today, prefs.locale);

  const addButton = (
    <Link href="/accounts/new" className={buttonVariants({ className: "h-11 w-full gap-2" })}>
      <PlusIcon className="size-4" aria-hidden />
      {m.add}
    </Link>
  );

  if (accounts.length === 0) {
    return (
      <div className="flex flex-col items-center gap-6 py-16 text-center">
        <p className="max-w-xs text-sm text-muted-foreground">{m.empty}</p>
        <div className="w-full max-w-xs">{addButton}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 py-6">
      <section className="rounded-xl border border-border p-4">
        <p className="text-sm text-muted-foreground">{m.total}</p>
        <p
          className={`font-heading text-3xl font-semibold tracking-tight tabular-nums ${
            total < 0n ? "text-destructive" : ""
          }`}
        >
          {formatMoney(total, prefs.baseCurrency, prefs.locale)}
        </p>
        {notes.converted ? (
          <p className="mt-1 text-xs text-muted-foreground">
            {format(m.totalConverted, {
              currencies: currencies(notes.converted.currencies),
              date: rateDate(notes.converted.date),
            })}
          </p>
        ) : null}
        {notes.stale ? (
          <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
            {format(m.totalStale, {
              currencies: currencies(notes.stale.currencies),
              date: rateDate(notes.stale.date),
            })}
          </p>
        ) : null}
        {notes.missing.length > 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">
            {format(m.totalExcludes, { currencies: currencies(notes.missing) })}
          </p>
        ) : null}
      </section>

      <ul className="-mx-3 flex flex-col">
        {active.map((account) => (
          <AccountRow
            key={account.id}
            account={account}
            locale={prefs.locale}
            typeLabels={m.types}
          />
        ))}
      </ul>

      {addButton}

      {archived.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">{m.archivedSection}</h2>
          <ul className="-mx-3 flex flex-col">
            {archived.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                locale={prefs.locale}
                typeLabels={m.types}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
