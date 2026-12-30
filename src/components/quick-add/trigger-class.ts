/**
 * The floating "+" (thumb zone, above the tab bar and the home indicator).
 * Shared by the real trigger and its instant fallback so they line up.
 */
export const QUICK_ADD_TRIGGER_CLASS =
  "fixed right-[max(env(safe-area-inset-right),1rem)] bottom-[calc(3.5rem+env(safe-area-inset-bottom)+1rem)] z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform outline-none active:scale-95 focus-visible:ring-4 focus-visible:ring-ring/50 motion-reduce:transition-none motion-reduce:active:scale-100 md:right-8 md:bottom-8";
