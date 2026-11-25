"use client";

import { Toast } from "@base-ui/react/toast";

import { QuickAddDrawer } from "@/components/quick-add/quick-add-drawer";
import { QuickAddToasts } from "@/components/quick-add/quick-add-toasts";
import type { Messages } from "@/lib/i18n";

/** Quick-add (SPEC §8.1): the floating "+", its sheet and the Undo toast. */
export function QuickAdd({
  messages,
}: {
  messages: {
    quickAdd: Messages["quickAdd"];
    errors: Messages["transactions"]["form"]["errors"];
    labels: Messages["labels"]["picker"];
  };
}) {
  return (
    <Toast.Provider limit={1}>
      <QuickAddDrawer messages={messages} />
      <QuickAddToasts />
    </Toast.Provider>
  );
}
