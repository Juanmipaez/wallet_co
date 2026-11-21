import Link from "next/link";

import { AccountTypeIcon } from "@/components/accounts/account-type-icon";
import { formatMoney } from "@/lib/finance/money";
import type { Account } from "@/lib/db/accounts";
import type { Messages } from "@/lib/i18n";

/** One account in the list. Opens the edit form for now; the detail page comes with #19. */
export function AccountRow({
  account,
  locale,
  typeLabels,
}: {
  account: Account;
  locale: string;
  typeLabels: Messages["accounts"]["types"];
}) {
  const negative = account.balance < 0n;

  return (
    <li>
      <Link
        href={`/accounts/${account.id}/edit`}
        className={`flex min-h-16 items-center gap-3 rounded-xl px-3 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 ${
          account.archived ? "opacity-60" : ""
        }`}
      >
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: account.color ?? "var(--muted-foreground)" }}
        >
          <AccountTypeIcon type={account.type} className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{account.name}</span>
          <span className="truncate text-xs text-muted-foreground">
            {typeLabels[account.type]}
          </span>
        </span>
        <span
          className={`shrink-0 font-medium tabular-nums ${negative ? "text-destructive" : ""}`}
        >
          {formatMoney(account.balance, account.currency, locale)}
        </span>
      </Link>
    </li>
  );
}
