import { expect, test, type Page } from "@playwright/test";

import { todayInTimeZone } from "@/lib/dates";
import { monthOf, safeToSpend } from "@/lib/finance/budget";
import { addDays } from "@/lib/finance/dates";
import { formatMoney, minor } from "@/lib/finance/money";
import { cycleOf, statementDateIn } from "@/lib/finance/statement";
import { format } from "@/lib/i18n";

import { createAccount, createCard } from "./helpers/accounts";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const h = m.home;
const b = m.budget;
const q = m.quickAdd;
const t = m.transactions;
const e = m.budget.expected;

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

/** A visible form field by its label (pages visited before stay in the DOM, hidden). */
function field(page: Page, label: string) {
  return page.getByLabel(label).filter({ visible: true });
}

/** Adds an expected income item from Budget, dated `date`, in "Honorarios" (receiving needs a category). */
async function addExpected(page: Page, amount: string, note: string, date: string) {
  await page.goto("/budget");
  await page.getByRole("link", { name: e.add, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/budget/expected/new");
  await field(page, e.form.amount).fill(amount);
  await field(page, e.form.date).fill(date);
  await field(page, e.form.category).selectOption({ label: "Honorarios" });
  await field(page, e.form.note).fill(note);
  await page.getByRole("button", { name: e.form.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/budget");
}

/** Marks a Home item received into "Caja" and expects to land back Home. */
async function receiveFromHome(page: Page, note: string) {
  const item = page.getByTestId("home-expected-item").filter({ hasText: note });
  await item.getByRole("link", { name: e.markReceived, exact: true }).click();
  await page.waitForURL((url) => url.pathname.endsWith("/receive") && url.searchParams.get("from") === "home");
  // The back link above the title (the tab bar has an "Inicio" link too).
  const back = page.getByRole("heading", { name: e.receive.title, level: 2 }).locator("xpath=preceding-sibling::a[1]");
  await expect(back).toHaveText(e.backHome);
  await expect(back).toHaveAttribute("href", "/");
  await field(page, e.receive.account).selectOption({ label: "Caja · COP" });
  await page.getByRole("button", { name: e.receive.confirm, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/");
}

test("Home lists expected income due within 7 days, overdue first, and marks it received (#61)", async ({
  page,
  request,
}) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  await signUpAndOnboard(page, request, `e2e-home-expected-${test.info().project.name}-${Date.now()}@example.test`);
  await createAccount(page, "Caja", "COP", "1m");

  const section = page.getByRole("region", { name: h.expectedDue.title });
  const items = page.getByTestId("home-expected-item");

  // Nothing expected: no section.
  await page.goto("/");
  await expect(page.getByTestId("net-worth")).toBeVisible();
  await expect(section).toHaveCount(0);

  await addExpected(page, "200k", "Bono soon", addDays(today, 3));
  await addExpected(page, "500k", "Pago proyecto", addDays(today, -3));
  await addExpected(page, "900k", "Prima later", addDays(today, 8));
  await addExpected(page, "100k", "Reembolso cancelado", addDays(today, -1));
  await page.getByRole("link", { name: format(e.edit, { name: "Reembolso cancelado" }) }).click();
  await page.waitForURL((url) => url.pathname.endsWith("/edit"));
  await page.getByRole("button", { name: e.cancelItem, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/budget");

  // Due within 7 days or overdue, overdue first; not day 8, not cancelled.
  await page.goto("/");
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText("Pago proyecto");
  await expect(items.first()).toContainText(e.overdue);
  await expect(items.first()).toContainText(cop(500_000));
  await expect(items.last()).toContainText("Bono soon");
  await expect(items.last()).not.toContainText(e.overdue);
  await expect(section).not.toContainText("Prima later");
  await expect(section).not.toContainText("Reembolso cancelado");
  await expect(section.getByRole("link", { name: h.expectedDue.all })).toHaveAttribute("href", "/budget");

  // "Marcar recibido" comes back Home, and the item leaves the list.
  await receiveFromHome(page, "Pago proyecto");
  await expect(items).toHaveCount(1);
  await expect(page.getByTestId("net-worth")).toHaveText(cop(1_500_000));

  // Nothing left due: the section hides.
  await receiveFromHome(page, "Bono soon");
  await expect(section).toHaveCount(0);
});

/** Assigns `amount` to Mercado for this month from Budget. */
async function assignMercado(page: Page, amount: string) {
  await page.goto("/budget");
  const input = page.getByLabel(format(b.assignLabel, { category: "Mercado" }), { exact: true });
  await input.fill(amount);
  await input.press("Enter");
  await expect(page.getByText(b.saving)).toBeHidden();
}

test("Home shows money left to assign, the same as Budget, and hides it at 0 or below (#62)", async ({
  page,
  request,
}) => {
  await signUpAndOnboard(page, request, `e2e-home-to-assign-${test.info().project.name}-${Date.now()}@example.test`);
  await createAccount(page, "Caja", "COP", "1m");

  const notice = page.getByTestId("home-to-assign");

  // Nothing assigned: all 1.000.000 is left to assign, and it opens Budget.
  await page.goto("/");
  await expect(notice).toHaveText(format(h.toAssign.text, { amount: cop(1_000_000) }));
  await notice.click();
  await page.waitForURL((url) => url.pathname === "/budget");
  await expect(page.getByTestId("to-assign")).toHaveText(cop(1_000_000));

  // Everything assigned: To assign = 0, no notice.
  await assignMercado(page, "1m");
  await page.goto("/");
  await expect(page.getByTestId("budget-bar")).toBeVisible();
  await expect(notice).toHaveCount(0);

  // Over-assigned: To assign < 0, still no notice.
  await assignMercado(page, "1200k");
  await expect(page.getByTestId("to-assign")).toHaveText(cop(-200_000));
  await page.goto("/");
  await expect(page.getByTestId("budget-bar")).toBeVisible();
  await expect(notice).toHaveCount(0);
});

test("Home lists accounts not checked against the bank in 30 days and reconciles them (#63)", async ({
  page,
  request,
}) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  const r = m.accountDetail.reconcile;
  await signUpAndOnboard(page, request, `e2e-home-reconcile-${test.info().project.name}-${Date.now()}@example.test`);
  await createAccount(page, "Caja vieja", "COP", "100k", addDays(today, -45));
  await createAccount(page, "Caja nueva", "COP", "100k", today);
  await createAccount(page, "Caja archivada", "COP", "100k", addDays(today, -45));

  // Archive the third one from its edit page.
  await page.getByRole("link", { name: /Caja archivada/ }).click();
  await page.waitForURL((url) => /^\/accounts\/[^/]+$/.test(url.pathname));
  await page.goto(`${new URL(page.url()).pathname}/edit`);
  await page.getByRole("button", { name: m.accounts.form.archive, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  // Only the account opened 45 days ago: not the new one, not the archived one.
  const section = page.getByRole("region", { name: h.reconcileDue.title });
  const items = page.getByTestId("home-reconcile-item");
  await page.goto("/");
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText("Caja vieja");
  await expect(items.first()).toContainText(format(h.reconcileDue.never, { days: 45 }));
  await expect(section).not.toContainText("Caja nueva");
  await expect(section).not.toContainText("Caja archivada");

  // Its back link goes Home, and so does saving; the section then hides.
  await items.first().getByRole("link").click();
  await page.waitForURL((url) => url.pathname.endsWith("/reconcile") && url.searchParams.get("from") === "home");
  const back = page
    .getByRole("heading", { name: format(r.title, { account: "Caja vieja" }), level: 2 })
    .locator("xpath=preceding-sibling::a[1]");
  await expect(back).toHaveText(r.backHome);
  await expect(back).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: r.cancel, exact: true })).toHaveAttribute("href", "/");
  await page.getByLabel(r.balance).fill("100k");
  await page.getByRole("button", { name: r.confirm, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByTestId("net-worth")).toBeVisible();
  await expect(section).toHaveCount(0);
});

/** Quick-adds a `thousands`k expense in Mercado, then dates it `date` on `installments` from Activity. */
async function cardPurchase(page: Page, thousands: string, date: string, installments: string) {
  await quickExpense(page, [...thousands, q.keys.thousands]);
  await page.goto("/activity");
  await page
    .getByRole("link", { name: /Mercado/ })
    .filter({ hasText: cop(-Number(thousands) * 1000) })
    .filter({ visible: true })
    .click();
  await page.getByLabel(t.form.date, { exact: true }).fill(date);
  await page.getByLabel(t.form.installments, { exact: true }).selectOption(installments);
  await page.getByRole("button", { name: t.form.save, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/activity");
}

test("Home lists card purchases with 1–2 installments left and opens the card (#64)", async ({ page, request }) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  // createCard: statement on the 20th. The last closed statement, and the
  // 10th of the month 11 statements before it: billed through 11 DE 12.
  const lastStatement = cycleOf(today, { statement_day: 20, due_day: 5 }).start;
  const year = Number(lastStatement.slice(0, 4));
  const month = Number(lastStatement.slice(5, 7));
  const elevenBack = statementDateIn(month <= 11 ? year - 1 : year, ((month + 12 - 11 - 1) % 12) + 1, 10);
  await signUpAndOnboard(page, request, `e2e-home-installments-${test.info().project.name}-${Date.now()}@example.test`);
  // The only account, so quick-add records on it; opened before the purchases.
  await createCard(page, "Visa cuotas", "0", addDays(elevenBack, -1));

  const section = page.getByRole("region", { name: h.installmentsEnding.title });
  const items = page.getByTestId("home-installment-ending");

  // No purchases yet: nothing to show.
  await page.goto("/");
  await expect(page.getByTestId("net-worth")).toBeVisible();
  await expect(section).toHaveCount(0);

  // 120.000 on 12 installments, 11 billed; 20.000 on 2, bought today (00 DE 02, not started).
  await cardPurchase(page, "120", elevenBack, "12");
  await cardPurchase(page, "20", today, "2");

  await page.goto("/");
  await expect(items).toHaveCount(1);
  const c = m.accountDetail.card.installments;
  await expect(items.first()).toContainText("Mercado");
  await expect(items.first()).toContainText("Visa cuotas");
  await expect(items.first()).toContainText(format(c.progress, { billed: "11", count: "12" }));
  // 120.000 − 11/12 of it.
  await expect(items.first()).toContainText(format(c.remaining, { amount: cop(10_000) }));
  await expect(section).not.toContainText(format(c.progress, { billed: "00", count: "02" }));

  // It opens the card's page.
  await items.first().getByRole("link").click();
  await expect(page.getByRole("heading", { name: "Visa cuotas" })).toBeVisible();
});
