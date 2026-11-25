import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";

/** A Settings row that opens a sub-page (Categories, Labels…). */
export function SettingsLink({
  href,
  icon: Icon,
  title,
  hint,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  hint: string;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-16 items-center gap-3 rounded-xl border border-border px-4 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{title}</span>
        <span className="truncate text-xs text-muted-foreground">{hint}</span>
      </span>
      <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
