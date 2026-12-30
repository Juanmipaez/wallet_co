"use client";

import { useEffect } from "react";

/**
 * Sets <html lang> to the user's locale (#72). The root layout can't read the
 * session, so it renders the default and this corrects it once known.
 */
export function DocumentLang({ locale }: { locale: string }) {
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return null;
}
