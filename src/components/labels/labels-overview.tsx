import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { LabelRow } from "@/components/labels/label-row";
import { BackLink } from "@/components/shell/back-link";
import { buttonVariants } from "@/components/ui/button";
import { listLabelsWithUsage } from "@/lib/db/labels";
import { getProfilePrefs } from "@/lib/db/profile";
import { getLocaleMessages } from "@/lib/i18n/server";
import { sortByName } from "@/lib/labels/sort";

/** Settings › Labels: every label with its use count. Reads the session: render inside <Suspense>. */
export async function LabelsOverview() {
  const [labels, prefs] = await Promise.all([listLabelsWithUsage(), getProfilePrefs()]);
  const m = (await getLocaleMessages()).labels;

  return (
    <div className="flex flex-col gap-6 py-6">
      <div className="flex flex-col gap-1">
        <BackLink href="/settings" label={m.backToSettings} />
        <h2 className="font-heading text-xl font-semibold tracking-tight">{m.title}</h2>
      </div>

      {labels.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{m.empty}</p>
      ) : (
        <ul className="-mx-3 flex flex-col">
          {sortByName(labels, prefs.locale).map((label) => (
            <LabelRow key={label.id} label={label} messages={m} />
          ))}
        </ul>
      )}

      <Link href="/settings/labels/new" className={buttonVariants({ className: "h-11 w-full gap-2" })}>
        <PlusIcon className="size-4" aria-hidden />
        {m.add}
      </Link>
    </div>
  );
}
