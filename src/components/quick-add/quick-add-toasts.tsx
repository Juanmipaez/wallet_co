"use client";

import { Toast } from "@base-ui/react/toast";

/**
 * The "Gasto guardado · Deshacer" toast, above the tab bar and the "+" button.
 * The provider keeps one at a time, so no stacking styles are needed.
 */
export function QuickAddToasts() {
  const { toasts } = Toast.useToastManager();

  return (
    <Toast.Portal>
      <Toast.Viewport className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom)+5rem)] z-50 mx-auto w-full max-w-md px-[max(env(safe-area-inset-left),1rem)] md:bottom-24">
        {toasts.map((toast) => (
          <Toast.Root
            key={toast.id}
            toast={toast}
            className="rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-lg transition-[opacity,translate] duration-200 [transform:translateX(var(--toast-swipe-movement-x,0))_translateY(var(--toast-swipe-movement-y,0))] data-[ending-style]:opacity-0 data-[limited]:hidden data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0 motion-reduce:transition-none"
          >
            <Toast.Content className="flex items-center gap-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <Toast.Title className="text-sm font-medium" />
                <Toast.Description className="truncate text-xs text-muted-foreground tabular-nums" />
              </div>
              {toast.actionProps ? (
                <Toast.Action className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold text-primary outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50" />
              ) : null}
            </Toast.Content>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
}
