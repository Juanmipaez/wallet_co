import { expect, type Page } from "@playwright/test";

import { m } from "./messages";

const a = m.accounts;

/** Creates a cash account through the form and waits for it in the list. */
export async function createAccount(page: Page, name: string, currency: string, balance: string) {
  await page.goto("/accounts/new");
  await page.getByLabel(a.form.name).fill(name);
  await page.getByText(a.types.cash, { exact: true }).click();
  await page.getByText(currency, { exact: true }).click();
  await page.getByLabel(a.form.balance).fill(balance);
  await page.getByRole("button", { name: a.form.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");
  await expect(page.getByText(name)).toBeVisible();
}
