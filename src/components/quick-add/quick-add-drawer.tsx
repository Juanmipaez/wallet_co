"use client";

import { Drawer } from "@base-ui/react/drawer";
import { Toast } from "@base-ui/react/toast";
import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { getQuickAddData, undoTransaction, undoTransfer } from "@/app/(app)/activity/actions";
import { QuickAddSheet, type QuickAddSaved } from "@/components/quick-add/quick-add-sheet";
import type { QuickAddData } from "@/lib/db/quick-add";
import type { Messages } from "@/lib/i18n";

/** How long the "saved · Undo" toast stays (SPEC §8.1). */
const UNDO_TIMEOUT_MS = 5000;

/**
 * Floating "+" (thumb zone, above the tab bar and the home indicator) that
 * opens the quick-add sheet. Data loads when the sheet opens, never in the
 * layout: the last loaded data shows at once and refreshes in the background.
 */
export function QuickAddDrawer({
  messages,
}: {
  messages: {
    quickAdd: Messages["quickAdd"];
    errors: Messages["transactions"]["form"]["errors"];
    labels: Messages["labels"]["picker"];
  };
}) {
  const m = messages.quickAdd;
  const router = useRouter();
  const toasts = Toast.useToastManager();
  const [open, setOpen] = useState(false);
  /** Bumped on every open so the sheet starts empty. */
  const [session, setSession] = useState(0);
  const [data, setData] = useState<QuickAddData | null>(null);
  const [status, setStatus] = useState<"loading" | "error" | "ready">("loading");

  function load(hasData: boolean) {
    if (!hasData) setStatus("loading");
    void getQuickAddData().then((result) => {
      if (result.ok) {
        setData(result.data);
        setStatus("ready");
      } else if (!hasData) {
        setStatus("error");
      }
    });
  }

  function saved(entry: QuickAddSaved) {
    setOpen(false);
    router.refresh(); // balances and lists on the current page
    const titles = { expense: m.savedExpense, income: m.savedIncome, transfer: m.savedTransfer };
    // A transfer's Undo removes both legs.
    const undo = entry.kind === "transfer" ? undoTransfer : undoTransaction;
    const id = toasts.add({
      title: titles[entry.kind],
      description: [entry.amountText, entry.detail].filter(Boolean).join(" · "),
      timeout: UNDO_TIMEOUT_MS,
      actionProps: {
        children: m.undo,
        onClick: () => {
          toasts.close(id);
          void undo(entry.id).then((result) => {
            router.refresh();
            toasts.add({ title: result.ok ? m.undone : m.undoFailed });
          });
        },
      },
    });
  }

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setSession((current) => current + 1);
          load(data !== null);
        }
      }}
    >
      <Drawer.Trigger
        aria-label={m.open}
        className="fixed right-[max(env(safe-area-inset-right),1rem)] bottom-[calc(3.5rem+env(safe-area-inset-bottom)+1rem)] z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform outline-none active:scale-95 focus-visible:ring-4 focus-visible:ring-ring/50 motion-reduce:transition-none motion-reduce:active:scale-100 md:right-8 md:bottom-8"
      >
        <PlusIcon className="size-7" aria-hidden />
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-50 bg-black opacity-[calc(0.4*(1-var(--drawer-swipe-progress,0)))] transition-opacity duration-300 data-[ending-style]:opacity-0 data-[ending-style]:duration-[calc(var(--drawer-swipe-strength,1)*300ms)] data-[starting-style]:opacity-0 data-[swiping]:duration-0 motion-reduce:transition-none" />
        <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
          <Drawer.Popup className="max-h-[calc(100dvh-env(safe-area-inset-top)-1rem)] w-full max-w-md overflow-y-auto rounded-t-3xl border border-b-0 border-border bg-background pb-[env(safe-area-inset-bottom)] shadow-2xl transition-transform duration-300 ease-out [transform:translateY(var(--drawer-swipe-movement-y,0))] data-[ending-style]:[transform:translateY(100%)] data-[ending-style]:duration-[calc(var(--drawer-swipe-strength,1)*300ms)] data-[starting-style]:[transform:translateY(100%)] data-[swiping]:duration-0 motion-reduce:transition-none">
            <div className="mx-auto mt-2 mb-1 h-1.5 w-10 rounded-full bg-muted-foreground/30" aria-hidden />
            <Drawer.Title className="sr-only">{m.title}</Drawer.Title>
            <Drawer.Content>
              <QuickAddSheet
                key={session}
                data={data}
                status={status}
                onRetry={() => load(false)}
                onSaved={saved}
                messages={messages}
              />
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
