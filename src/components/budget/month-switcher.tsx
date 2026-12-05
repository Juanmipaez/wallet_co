import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { addMonths, type Month } from "@/lib/finance/budget";
import type { Messages } from "@/lib/i18n";

/** "diciembre de 2026" / "December 2026". Built from the parts: no timezone involved. */
function monthName(month: Month, locale: string): string {
  const [year = 0, mon = 1] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(
    Date.UTC(year, mon - 1, 1),
  );
}

/** Previous / next month links around the month's name, within the months the budget offers. */
export function MonthSwitcher({
  month,
  first,
  last,
  locale,
  messages: m,
}: {
  month: Month;
  first: Month;
  last: Month;
  locale: string;
  messages: Messages["budget"];
}) {
  const arrow = buttonVariants({ variant: "ghost", size: "icon", className: "size-11" });
  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);

  return (
    <nav className="flex items-center justify-between gap-2" aria-label={monthName(month, locale)}>
      {previous >= first ? (
        <Link href={`/budget?month=${previous}`} className={arrow} aria-label={m.previousMonth}>
          <ChevronLeftIcon className="size-5" aria-hidden />
        </Link>
      ) : (
        <span className="size-11" aria-hidden />
      )}
      <h2 className="font-heading text-lg font-semibold tracking-tight first-letter:uppercase">
        {monthName(month, locale)}
      </h2>
      {next <= last ? (
        <Link href={`/budget?month=${next}`} className={arrow} aria-label={m.nextMonth}>
          <ChevronRightIcon className="size-5" aria-hidden />
        </Link>
      ) : (
        <span className="size-11" aria-hidden />
      )}
    </nav>
  );
}
