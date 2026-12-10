import { expect, test, type Page } from "@playwright/test";

import { todayInTimeZone } from "@/lib/dates";
import { addDays } from "@/lib/finance/dates";
import { D } from "@/lib/finance/decimal";
import { formatMoney, minor } from "@/lib/finance/money";
import { eaToMv, formatPercent } from "@/lib/finance/rates";
import { dailySavingsInterest } from "@/lib/finance/savings";
import { format } from "@/lib/i18n";

import { runCron } from "./helpers/cron";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;
const r = m.accountDetail.rates;

// Its own user: the balance below must start from a known account.
test.use({ storageState: { cookies: [], origins: [] } });

/** The account page's balance. Earlier pages stay mounted but hidden, hence the filter. */
function balance(page: Page, text: string) {
  return page.getByText(text, { exact: true }).filter({ visible: true }).and(page.locator("p"));
}

/** A "show the math" row (#42), found by its label. */
function mathRow(page: Page, label: string) {
  return page.locator("dl > div").filter({ visible: true }).filter({ has: page.getByText(label, { exact: true }) });
}

async function openAccount(page: Page, name: string) {
  await page.goto("/accounts");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

test("the nightly job posts daily interest once, however often it runs (#37)", async ({ page, request }) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  const opened = addDays(today, -3);
  await signUpAndOnboard(page, request, `e2e-interest-${test.info().project.name}-${Date.now()}@example.test`);

  // A made-up cajita: 2.000.000 COP at 9,35 % E.A., opened three days ago.
  await page.goto("/accounts/new");
  await page.getByLabel(a.form.name).fill("Cajita interés e2e");
  await page.getByText(a.types.savings, { exact: true }).click();
  await page.getByLabel(a.form.balance).fill("2m");
  await page.getByLabel(a.form.date).fill(opened);
  await page.getByLabel(a.form.interest.enabled).check();
  await page.getByRole("button", { name: a.form.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");

  await openAccount(page, "Cajita interés e2e");
  await page.getByRole("button", { name: r.addFirst }).click();
  await page.getByLabel(r.rate, { exact: true }).fill("9,35");
  await page.getByLabel(r.effectiveFrom, { exact: true }).fill(opened);
  await page.getByRole("button", { name: r.save }).click();
  // Wait for the saved rate, not the balance: that was on screen before saving,
  // so it doesn't prove the rate exists when the job runs (#48).
  const ea = new D("0.0935");
  const shownRate = format(r.current, {
    ea: formatPercent(ea, "es-CO"),
    mv: formatPercent(eaToMv(ea), "es-CO"),
  });
  await expect(page.getByText(shownRate, { exact: true })).toBeVisible();
  await expect(balance(page, formatMoney(minor(200_000_000n), "COP", "es-CO"))).toBeVisible();

  // Three days earned: opened, opened + 1 and yesterday. Same engine as the job.
  const postings = dailySavingsInterest({
    openingBalance: minor(200_000_000n),
    openingDate: opened,
    dayCount: 365,
    rates: [{ rateEa: new D("0.0935"), effectiveFrom: opened }],
    flows: [],
    posted: [],
    through: addDays(today, -1),
  });
  expect(postings).toHaveLength(3);
  const expected = formatMoney(
    minor(postings.reduce((total, posting) => total + posting.amount, 200_000_000n)),
    "COP",
    "es-CO",
  );

  await runCron(request, "/api/cron/engines");
  await openAccount(page, "Cajita interés e2e");
  await expect(balance(page, expected)).toBeVisible();
  await expect(page.getByText("Rendimientos", { exact: true }).filter({ visible: true })).toHaveCount(3);

  // Running it again changes nothing.
  await runCron(request, "/api/cron/engines");
  await openAccount(page, "Cajita interés e2e");
  await expect(balance(page, expected)).toBeVisible();
  await expect(page.getByText("Rendimientos", { exact: true }).filter({ visible: true })).toHaveCount(3);

  // Show the math (#42): yesterday's row, the newest, on the balance with the two earlier days.
  const s = m.transactions.math.savings;
  await page.getByRole("link", { name: /Rendimientos/ }).filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: m.transactions.math.title })).toBeVisible();
  const money = (value: bigint) => formatMoney(minor(value), "COP", "es-CO");
  await expect(mathRow(page, s.balance)).toContainText(
    money(200_000_000n + postings[0]!.amount + postings[1]!.amount),
  );
  await expect(mathRow(page, s.rate)).toContainText(format(s.rateValue, { ea: formatPercent(ea, "es-CO") }));
  await expect(mathRow(page, s.dayCount)).toContainText(format(s.dayCountValue, { days: 365 }));
  await expect(mathRow(page, s.earned)).toContainText(money(postings[2]!.amount));
  // Worked out again from today's data, it's what was posted.
  await expect(page.getByRole("note")).toHaveCount(0);
});
