import { expect, type Page } from "@playwright/test";

import { m as es, mEn as en } from "./messages";

/** The shell is in English: <html lang>, the tab bar and the header button. */
export async function expectEnglishShell(page: Page): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const nav = page.getByRole("navigation", { name: en.nav.label });
  for (const key of ["home", "accounts", "budget", "activity"] as const) {
    await expect(nav.getByRole("link", { name: en.nav[key], exact: true })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: en.nav.settings, exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: es.nav.label })).toHaveCount(0);
}

/** The shell is in Spanish: the mirror of expectEnglishShell. */
export async function expectSpanishShell(page: Page): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("lang", "es-CO");
  const nav = page.getByRole("navigation", { name: es.nav.label });
  for (const key of ["home", "accounts", "budget", "activity"] as const) {
    await expect(nav.getByRole("link", { name: es.nav[key], exact: true })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: es.nav.settings, exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: en.nav.label })).toHaveCount(0);
}
