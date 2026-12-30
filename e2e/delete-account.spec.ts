import { expect, test } from "@playwright/test";

import { format } from "@/lib/i18n";

import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const d = m.settings.deleteAccount;

// A throwaway user per run: never the shared one other tests sign in as.
test.use({ storageState: { cookies: [], origins: [] } });

test("deletes the account and all its data, then lands on login", async ({ page, request }, testInfo) => {
  const email = `e2e-delete-${testInfo.project.name}-${Date.now()}@example.test`;
  await signUpAndOnboard(page, request, email);

  // Some data to delete.
  await page.goto("/accounts/new");
  await page.getByLabel(m.accounts.form.name).fill("Por borrar");
  await page.getByText(m.accounts.types.cash, { exact: true }).click();
  await page.getByLabel(m.accounts.form.balance).fill("10k");
  await page.getByRole("button", { name: m.accounts.form.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  await page.goto("/settings");
  await page.getByRole("button", { name: d.title }).click();
  await expect(page.getByText(d.warning)).toBeVisible();

  // Cancel goes back without deleting anything.
  await page.getByRole("button", { name: d.cancel }).click();
  await expect(page.getByText(d.warning)).toBeHidden();
  await page.getByRole("button", { name: d.title }).click();

  const confirmField = page.getByLabel(format(d.confirmLabel, { word: d.confirmWord }));
  const deleteButton = page.getByRole("button", { name: d.confirm });

  await expect(deleteButton).toBeDisabled();
  await confirmField.fill("eliminar cuenta");
  await expect(deleteButton).toBeDisabled();

  await confirmField.fill(d.confirmWord.toLowerCase());
  await expect(deleteButton).toBeEnabled();
  await deleteButton.click();

  await expect(page).toHaveURL(/\/login\?deleted=1$/);
  await expect(page.getByRole("status")).toHaveText(m.login.accountDeleted);

  // Signed out: the app sends them back to login.
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  // That every row is gone is checked in supabase/tests/delete_account.test.sql.
});
