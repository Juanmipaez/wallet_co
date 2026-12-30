import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { AccountRow } from "@/components/accounts/account-row";
import { NetWorthCard } from "@/components/accounts/net-worth-card";
import { buttonVariants } from "@/components/ui/button";
import { listAccounts } from "@/lib/db/accounts";
import { getNetWorth } from "@/lib/db/net-worth";
import { getProfilePrefs } from "@/lib/db/profile";
import { getLocaleMessages } from "@/lib/i18n/server";

/** Total + active accounts + archived accounts. Reads the session: render inside <Suspense>. */
export async function AccountsOverview() {
  const [accounts, prefs, netWorth] = await Promise.all([listAccounts(), getProfilePrefs(), getNetWorth()]);
  const m = (await getLocaleMessages()).accounts;
  const active = accounts.filter((account) => !account.archived);
  const archived = accounts.filter((account) => account.archived);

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
      <NetWorthCard netWorth={netWorth} title={m.total} messages={m} />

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
