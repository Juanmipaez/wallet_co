import { expect, test, type Page } from "@playwright/test";

import { formatMoney, minor } from "@/lib/finance/money";
import { format } from "@/lib/i18n";

import { createAccount } from "./helpers/accounts";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const b = m.budget;
const e = m.budget.expected;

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

/** The category's row on the Budget screen. */
function categoryRow(page: Page, category: string) {
  return page
    .getByRole("listitem")
    .filter({ has: page.getByLabel(format(b.assignLabel, { category }), { exact: true }) });
}

/**
 * A form field by its label. Pages visited before stay in the DOM, hidden
 * (cacheComponents), and the forms share labels: only the visible one counts.
 */
function field(page: Page, label: string) {
  return page.getByLabel(label).filter({ visible: true });
}

function expectedItem(page: Page, name: string) {
  return page.getByTestId("expected-item").filter({ hasText: name });
}

async function addExpected(page: Page, amount: string, note: string, category?: string) {
  await page.getByRole("link", { name: e.add, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/budget/expected/new");
  await field(page, e.form.amount).fill(amount);
  if (category) await field(page, e.form.category).selectOption({ label: category });
  await field(page, e.form.note).fill(note);
  await page.getByRole("button", { name: e.form.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/budget");
}

test.describe("with its own user", () => {
  // To assign must start from a known set of accounts.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("expected income is planned with, marked, received and cancelled (#54)", async ({ page, request }) => {
    const user = `e2e-expected-${test.info().project.name}-${Date.now()}@example.test`;
    await signUpAndOnboard(page, request, user);
    await createAccount(page, "Caja", "COP", "1m");

    await page.goto("/budget");
    await expect(page.getByText(e.empty)).toBeVisible();

    // Added: listed apart, never added to To assign.
    await addExpected(page, "500k", "Pago proyecto", "Honorarios");
    await expect(expectedItem(page, "Pago proyecto")).toContainText(cop(500_000));
    await expect(page.getByTestId("expected-total")).toHaveText(cop(500_000));
    await expect(toAssign(page)).toHaveText(cop(1_000_000));

    // Assigning more than there is: amber, covered by the expected money, and
    // the category assigned last is the one marked.
    await assign(page, "Mercado", "600k");
    await assign(page, "Vivienda", "600k");
    await expect(toAssign(page)).toHaveText(cop(-200_000));
    await expect(page.getByTestId("relying-on-expected")).toHaveText(
      format(b.relyingOnExpected, { amount: cop(200_000) }),
    );
    await expect(page.getByText(format(b.overAssigned, { amount: cop(200_000) }))).toHaveCount(0);
    await expect(categoryRow(page, "Vivienda").getByText(b.relying)).toBeVisible();
    await expect(categoryRow(page, "Mercado").getByText(b.relying)).toHaveCount(0);

    // Edited down: only part is covered, the rest is short.
    await page.getByRole("link", { name: format(e.edit, { name: "Pago proyecto" }) }).click();
    await page.waitForURL((url) => url.pathname.endsWith("/edit"));
    await expect(field(page, e.form.amount)).toHaveValue("500.000");
    await field(page, e.form.amount).fill("100k");
    await page.getByRole("button", { name: e.form.save, exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/budget");
    await expect(page.getByTestId("expected-total")).toHaveText(cop(100_000));
    await expect(page.getByTestId("relying-on-expected")).toHaveText(
      format(b.relyingOnExpected, { amount: cop(100_000) }),
    );
    await expect(page.getByText(format(b.shortEvenWithExpected, { amount: cop(100_000) }))).toBeVisible();

    // Mark received: a different amount arrived; it's now real income.
    await expectedItem(page, "Pago proyecto").getByRole("link", { name: e.markReceived }).click();
    await page.waitForURL((url) => url.pathname.endsWith("/receive"));
    await expect(field(page, e.receive.amount)).toHaveValue("100.000");
    await expect(field(page, e.receive.category)).toHaveValue(/.+/);
    await field(page, e.receive.account).selectOption({ label: "Caja · COP" });
    await field(page, e.receive.amount).fill("150k");
    await page.getByRole("button", { name: e.receive.confirm, exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/budget");
    await expect(toAssign(page)).toHaveText(cop(-50_000));
    await expect(page.getByText(format(b.overAssigned, { amount: cop(50_000) }))).toBeVisible();
    await expect(page.getByTestId("relying-on-expected")).toHaveCount(0);
    await expect(page.getByTestId("expected-total")).toHaveCount(0);
    await expect(expectedItem(page, "Pago proyecto")).toHaveAttribute("data-status", "received");
    await expect(expectedItem(page, "Pago proyecto")).toContainText(e.received);

    // The income is in Activity, in its category.
    await page.goto("/activity");
    await expect(page.getByText("Pago proyecto")).toBeVisible();
    await expect(page.getByText(cop(150_000)).first()).toBeVisible();

    // Cancel and restore.
    await page.goto("/budget");
    await addExpected(page, "300k", "Bono");
    await expect(page.getByTestId("relying-on-expected")).toHaveText(
      format(b.relyingOnExpected, { amount: cop(50_000) }),
    );
    await page.getByRole("link", { name: format(e.edit, { name: "Bono" }) }).click();
    await page.waitForURL((url) => url.pathname.endsWith("/edit"));
    await page.getByRole("button", { name: e.cancelItem, exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/budget");
    await expect(expectedItem(page, "Bono")).toHaveAttribute("data-status", "cancelled");
    await expect(page.getByTestId("relying-on-expected")).toHaveCount(0);

    await expectedItem(page, "Bono").getByRole("button", { name: e.restore, exact: true }).click();
    await expect(expectedItem(page, "Bono")).toHaveAttribute("data-status", "expected");
    await expect(page.getByTestId("relying-on-expected")).toHaveText(
      format(b.relyingOnExpected, { amount: cop(50_000) }),
    );
  });
});
