import { expect, test, type Page } from "@playwright/test";

import { formatMoney, minor } from "@/lib/finance/money";
import { format } from "@/lib/i18n";

import { setProfileLocale } from "./helpers/local-db";
import { m as es, mEn as en } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

// A throwaway user whose profile locale is en: never the shared es-CO one.
test.use({ storageState: { cookies: [], origins: [] } });

const NAME = "Ada";
const ACCOUNT = "Wallet e2e";

/** The shell is in English: <html lang>, the tab bar and the header button. */
async function expectEnglishShell(page: Page) {
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const nav = page.getByRole("navigation", { name: en.nav.label });
  for (const key of ["home", "accounts", "budget", "activity"] as const) {
    await expect(nav.getByRole("link", { name: en.nav[key], exact: true })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: en.nav.settings, exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: es.nav.label })).toHaveCount(0);
}

test("a user with locale en sees the main screens in English", async ({ page, request }, testInfo) => {
  // One user is enough: the dark project would only repeat this with another one.
  test.skip(testInfo.project.name !== "light", "runs once, in the light project");

  const email = `e2e-i18n-${Date.now()}@example.test`;
  await signUpAndOnboard(page, request, email, NAME);
  await setProfileLocale(page, "en");

  // New account, in English. Amounts are typed es-CO style in every locale.
  await page.goto("/accounts/new");
  await expectEnglishShell(page);
  await expect(page.getByRole("heading", { name: en.accounts.form.newTitle })).toBeVisible();
  await page.getByLabel(en.accounts.form.name).fill(ACCOUNT);
  await page.getByText(en.accounts.types.cash, { exact: true }).click();
  await page.getByLabel(en.accounts.form.balance).fill("1.234.567");
  await page.getByRole("button", { name: en.accounts.form.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  // Money formats by the profile locale.
  const balance = formatMoney(minor(123_456_700n), "COP", "en");
  await expect(page.getByText(balance).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: en.nav.accounts })).toBeVisible();

  // Home: greeting and shell.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: format(en.home.greeting, { name: NAME }) })).toBeVisible();
  await expectEnglishShell(page);

  // Quick-add: an expense in the system "Other expenses" category.
  const q = en.quickAdd;
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  await expect(sheet.getByText(q.expense, { exact: true })).toBeVisible();
  for (const key of ["2", "5", q.keys.thousands]) {
    await sheet.getByRole("button", { name: key, exact: true }).click();
  }
  await sheet.getByRole("button", { name: q.more, exact: true }).click();
  await expect(sheet.getByText(q.allCategories)).toBeVisible();
  const otherExpenses = en.categories.systemNames.other_expense;
  await sheet.getByRole("button", { name: otherExpenses, exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(page.getByText(q.savedExpense)).toBeVisible();

  // Activity: the row shows the translated category and en money.
  await page.goto("/activity");
  await expect(page.getByRole("link", { name: en.transactions.add })).toBeVisible();
  await expect(page.getByText(en.transactions.today)).toBeVisible();
  await expect(page.getByText(otherExpenses).first()).toBeVisible();
  await expect(page.getByText(formatMoney(minor(-2_500_000n), "COP", "en")).first()).toBeVisible();
  await expect(page.getByText(es.categories.systemNames.other_expense)).toHaveCount(0);

  // Budget.
  await page.goto("/budget");
  await expect(page.getByText(en.budget.toAssign).first()).toBeVisible();
  await expect(page.getByText(en.budget.categories, { exact: true })).toBeVisible();
  await expect(page.getByText(otherExpenses).first()).toBeVisible();

  // Settings and categories: system ones translated, the user's own as named.
  await page.goto("/settings");
  await expect(page.getByText(en.settings.categoriesHint)).toBeVisible();
  await expect(page.getByRole("button", { name: en.settings.signOut })).toBeVisible();
  await page.goto("/settings/categories?kind=income");
  await expect(page.getByText(en.categories.systemNames.savings_interest)).toBeVisible();
  await expect(page.getByText(es.categories.systemNames.savings_interest)).toHaveCount(0);
});
