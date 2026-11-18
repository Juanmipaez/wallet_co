import { DEFAULT_LOCALE } from "@/config/app";
import { format, getMessages } from "@/lib/i18n";

/** Placeholder body for sections that arrive in a later milestone (SPEC §4). */
export function ComingSoon({ milestone }: { milestone: string }) {
  const m = getMessages(DEFAULT_LOCALE).placeholder;

  return (
    <div className="flex flex-1 items-center justify-center py-16">
      <p className="text-center text-sm text-muted-foreground">
        {format(m.comingSoon, { milestone })}
      </p>
    </div>
  );
}
