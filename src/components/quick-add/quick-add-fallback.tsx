import { PlusIcon } from "lucide-react";

import { QUICK_ADD_TRIGGER_CLASS } from "@/components/quick-add/trigger-class";

/**
 * The "+" before the user's language is known (#72): same place and look,
 * no text, inert. Only on a full page load; the layout stays mounted after.
 */
export function QuickAddFallback() {
  return (
    <div className={QUICK_ADD_TRIGGER_CLASS} aria-hidden>
      <PlusIcon className="size-7" aria-hidden />
    </div>
  );
}
