import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";

/** "‹ Parent" link above a sub-page title. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="-ml-2 flex min-h-11 w-fit items-center gap-1 rounded-lg pr-3 pl-1 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <ChevronLeftIcon className="size-5" aria-hidden />
      {label}
    </Link>
  );
}
