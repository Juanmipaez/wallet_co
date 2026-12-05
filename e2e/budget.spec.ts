import { expect, test, type Page } from "@playwright/test";

import { todayInTimeZone } from "@/lib/dates";
import { daysLeftInMonth, monthOf } from "@/lib/finance/budget";
import { formatMoney, minor } from "@/lib/finance/money";
import { format } from "@/lib/i18n";

import { createAccount } from "./helpers/accounts";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;
const b = m.budget;
const q = m.quickAdd;

/** COP pesos → the app's display text, e.g. 700000 → "$ 700.000". */
const cop = (pesos: number) => formatMoney(minor(BigInt(pesos) * 100n), "COP", "es-CO");

function toAssign(page: Page) {
  return page.getByTestId("to-assign");
}

/** Types an amount in a category's field and leaves it, which saves it. */
async function assign(page: Page, category: string, amount: string) {
  const field = page.getByLabel(format(b.assignLabel, { category }), { exact: true });
  await field.fill(amount);
  await field.press("Enter");
  await expect(page.getByText(b.saving)).toBeHidden();
}

async function openQuickAdd(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: q.open, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: q.title });
  await expect(sheet.getByRole("button", { name: q.more, exact: true })).toBeVisible();
  return sheet;
}

/** Records an expense in "Mercado" through quick-add, from the default account. */
async function quickExpense(page: Page, keys: string[]) {
  const sheet = await openQuickAdd(page);
  for (const key of keys) await sheet.getByRole("button", { name: key, exact: true }).click();
  await sheet.getByRole("button", { name: q.more, exact: true }).click();
  await sheet.getByRole("button", { name: "Mercado", exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(page.getByText(q.savedExpense)).toBeVisible();
}

/** Records a transfer from the default account to `to` through quick-add. */
async function quickTransfer(page: Page, keys: string[], to: string) {
  const sheet = await openQuickAdd(page);
  await sheet.getByText(q.transfer, { exact: true }).click();
  for (const key of keys) await sheet.getByRole("button", { name: key, exact: true }).click();
  await sheet.getByRole("group", { name: q.to }).getByRole("button", { name: to, exact: true }).click();
  await sheet.getByRole("button", { name: q.save, exact: true }).click();
  await expect(sheet).toBeHidden();
}

test.describe("with its own user", () => {
  // To assign must start from a known set of accounts.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("assigning money to categories lowers To assign and carries over (#52)", async ({ page, request }) => {
    const user = `e2e-budget-${test.info().project.name}-${Date.now()}@example.test`;
    await signUpAndOnboard(page, request, user);

    // A wallet opened today with 1.000.000: money received this month.
    await page.goto("/accounts/new");
    await page.getByLabel(a.form.name).fill("Billetera");
    await page.getByText(a.types.wallet, { exact: true }).click();
    await page.getByLabel(a.form.balance).fill("1m");
    await page.getByRole("button", { name: a.form.save }).click();
    await page.waitForURL((url) => url.pathname === "/accounts");

    await page.goto("/budget");
    await expect(toAssign(page)).toHaveText(cop(1_000_000));
    // "Ajustes" isn't something to plan for.
    await expect(page.getByLabel(format(b.assignLabel, { category: "Ajustes" }))).toHaveCount(0);

    await assign(page, "Mercado", "300k");
    await expect(toAssign(page)).toHaveText(cop(700_000));

    // Saved: still there after a reload.
    await page.reload();
    await expect(page.getByLabel(format(b.assignLabel, { category: "Mercado" }), { exact: true })).toHaveValue(
      "300.000",
    );
    await expect(toAssign(page)).toHaveText(cop(700_000));

    // More than there is: red, with the amount over.
    await assign(page, "Vivienda", "800.000");
    await expect(toAssign(page)).toHaveText(cop(-100_000));
    await expect(page.getByText(format(b.overAssigned, { amount: cop(100_000) }))).toBeVisible();

    // A typo is rejected and nothing changes.
    await assign(page, "Transporte", "abc");
    await expect(page.getByText(b.errors.invalidAmount)).toBeVisible();
    await expect(toAssign(page)).toHaveText(cop(-100_000));

    // Blank gives the money back.
    await assign(page, "Vivienda", "");
    await expect(toAssign(page)).toHaveText(cop(700_000));

    // Next month starts with what was left to assign.
    await page.getByRole("link", { name: b.nextMonth }).click();
    await expect(page.getByText(b.carryover)).toBeVisible();
    await expect(toAssign(page)).toHaveText(cop(700_000));
    await expect(page.getByLabel(format(b.assignLabel, { category: "Mercado" }), { exact: true })).toHaveValue("");
  });

  test("each category shows what's spent and what's left (#53)", async ({ page, request }) => {
    const user = `e2e-budget-spent-${test.info().project.name}-${Date.now()}@example.test`;
    await signUpAndOnboard(page, request, user);
    await createAccount(page, "Caja menor", "COP", "1m");
    await createAccount(page, "Alcancía", "COP", "0");

    await page.goto("/budget");
    await assign(page, "Mercado", "300k");

    await quickExpense(page, ["5", "0", q.keys.thousands]);
    await page.goto("/budget");
    await expect(page.getByText(format(b.spentLeft, { spent: cop(50_000), left: cop(250_000) }))).toBeVisible();

    // Spending more than assigned: red, with how much over.
    await quickExpense(page, ["3", "0", "0", q.keys.thousands]);
    await page.goto("/budget");
    const over = page.getByText(format(b.overspent, { spent: cop(350_000), left: cop(50_000) }));
    await expect(over).toBeVisible();
    await expect(over).toHaveClass(/text-destructive/);

    // A transfer is neither spending nor money received.
    await quickTransfer(page, ["1", "0", "0", q.keys.thousands], "Alcancía");
    await page.goto("/budget");
    await expect(over).toBeVisible();
    await expect(toAssign(page)).toHaveText(cop(700_000));
  });

  test("shows what's safe to spend today from flexible categories (#55)", async ({ page, request }) => {
    const user = `e2e-budget-safe-${test.info().project.name}-${Date.now()}@example.test`;
    await signUpAndOnboard(page, request, user);
    await createAccount(page, "Caja menor", "COP", "1m");

    // The profile's default timezone decides "today".
    const today = todayInTimeZone(new Date(), "America/Bogota");
    const days = daysLeftInMonth(monthOf(today), today) ?? 0;
    const s = b.safeToSpend;
    const perDay = (pesos: number) => formatMoney(minor((BigInt(pesos) * 100n) / BigInt(days)), "COP", "es-CO");
    const free = (pesos: number) =>
      days === 1 ? format(s.lastDay, { amount: cop(pesos) }) : format(s.daysLeft, { amount: cop(pesos), days });
    const safe = page.getByTestId("safe-to-spend");

    await page.goto("/budget");
    // Mercado is flexible; Vivienda is fixed by default and doesn't count.
    await assign(page, "Mercado", "310k");
    await assign(page, "Vivienda", "400k");
    await quickExpense(page, ["1", "0", q.keys.thousands]);

    await page.goto("/budget");
    await expect(safe).toHaveText(perDay(300_000));
    await expect(page.getByText(free(300_000))).toBeVisible();

    // Over-assigned with nothing expected: the 110.000 that isn't there comes off.
    await assign(page, "Transporte", "400k");
    await expect(toAssign(page)).toHaveText(cop(-110_000));
    await page.reload();
    await expect(safe).toHaveText(perDay(590_000));
    await expect(page.getByText(format(s.lowered, { amount: cop(110_000) }))).toBeVisible();

    // Only for the current month.
    await page.getByRole("link", { name: b.nextMonth }).click();
    await expect(page.getByText(b.carryover)).toBeVisible();
    await expect(safe).toHaveCount(0);
  });
});
