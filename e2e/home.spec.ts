import { expect, test, type Page } from "@playwright/test";

import { todayInTimeZone } from "@/lib/dates";
import { monthOf, safeToSpend } from "@/lib/finance/budget";
import { formatMoney, minor } from "@/lib/finance/money";
import { format } from "@/lib/i18n";

import { createAccount, createCard } from "./helpers/accounts";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const h = m.home;
const b = m.budget;
const q = m.quickAdd;
const t = m.transactions;

/** COP pesos → the app's display text, e.g. 700000 → "$ 700.000". */
const cop = (pesos: number) => formatMoney(minor(BigInt(pesos) * 100n), "COP", "es-CO");

/** Records an expense in "Mercado" through quick-add, from the default account. */
async function quickExpense(page: Page, keys: string[]) {
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  await expect(sheet.getByRole("button", { name: q.more, exact: true })).toBeVisible();
  for (const key of keys) await sheet.getByRole("button", { name: key, exact: true }).click();
  await sheet.getByRole("button", { name: q.more, exact: true }).click();
  await sheet.getByRole("button", { name: "Mercado", exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(page.getByText(q.savedExpense)).toBeVisible();
}

// Its own user: every number on Home depends on exactly these accounts.
test.use({ storageState: { cookies: [], origins: [] } });

test("Home shows net worth, safe to spend, the budget, the next card payment and the last 5 transactions (#57)", async ({
  page,
  request,
}) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  await signUpAndOnboard(page, request, `e2e-home-${test.info().project.name}-${Date.now()}@example.test`);

  // No accounts yet: a way to add the first one.
  await page.goto("/");
  await expect(page.getByText(h.empty)).toBeVisible();
  await expect(page.getByRole("link", { name: m.accounts.add })).toBeVisible();

  await createAccount(page, "Caja home", "COP", "1m");
  await createCard(page, "Visa home", "300k", today);

  await page.goto("/budget");
  const field = page.getByLabel(format(b.assignLabel, { category: "Mercado" }), { exact: true });
  await field.fill("300k");
  await field.press("Enter");
  await expect(page.getByText(b.saving)).toBeHidden();

  // Six expenses from the cash account: 1.000, 2.000 … 6.000 = 21.000.
  for (const digit of ["1", "2", "3", "4", "5", "6"]) await quickExpense(page, [digit, q.keys.thousands]);

  await page.goto("/");

  // 1.000.000 − 21.000 spent − 300.000 owed on the card.
  await expect(page.getByTestId("net-worth")).toHaveText(cop(679_000));

  // Mercado is flexible: 300.000 − 21.000 left, over the days left this month.
  const safe = safeToSpend({ month: monthOf(today), today, flexibleLeft: minor(27_900_000n), short: minor(0n) });
  if (!safe) throw new Error("no safe to spend for the current month");
  await expect(page.getByTestId("safe-to-spend")).toHaveText(formatMoney(safe.perDay, "COP", "es-CO"));

  const budget = page.getByTestId("budget-bar");
  await expect(budget).toContainText(format(h.budget.spentOf, { spent: cop(21_000), assigned: cop(300_000) }));
  await expect(budget).toContainText(format(h.budget.left, { amount: cop(279_000) }));

  // 979.000 in cash covers the card's 300.000.
  const card = page.getByTestId("card-coverage");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Visa home");
  await expect(card).toContainText(cop(300_000));
  await expect(card).toHaveAttribute("data-state", "covered");
  await expect(page.getByRole("link", { name: h.nextCard.all })).toHaveCount(0);

  // The 5 newest, newest first: 1.000 isn't there.
  const recent = page.getByRole("region", { name: h.recent.title });
  const rows = recent.getByRole("listitem");
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toContainText(cop(6_000));
  await expect(rows.last()).toContainText(cop(2_000));
  await expect(recent).not.toContainText(cop(1_000));

  // Editing one from Home comes back Home.
  await rows.first().getByRole("link").click();
  await page.waitForURL((url) => url.pathname.endsWith("/edit"));
  await page.getByLabel(t.form.note).fill("Pan home");
  await page.getByRole("button", { name: t.form.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(rows.first()).toContainText("Pan home");

  // The budget bar opens Budget.
  await budget.click();
  await page.waitForURL((url) => url.pathname === "/budget");
});
