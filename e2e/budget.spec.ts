import { expect, test, type Page } from "@playwright/test";

import { formatMoney, minor } from "@/lib/finance/money";
import { format } from "@/lib/i18n";

import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;
const b = m.budget;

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
});
