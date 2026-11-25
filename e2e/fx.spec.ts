import { expect, test, type Page } from "@playwright/test";

import { todayInTimeZone } from "@/lib/dates";
import { D } from "@/lib/finance/decimal";
import { convertMinor } from "@/lib/finance/fx";
import { formatMoney, minor } from "@/lib/finance/money";
import { formatRateDate } from "@/lib/fx/notes";
import { format } from "@/lib/i18n";

import { ensureCopRate } from "./helpers/fx";
import { m } from "./helpers/messages";
import { signUpAndOnboard } from "./helpers/sign-up";

const a = m.accounts;

// Its own user: the shared one's total changes while other tests add expenses.
test.use({ storageState: { cookies: [], origins: [] } });

async function createAccount(page: Page, name: string, currency: string, balance: string) {
  await page.goto("/accounts/new");
  await page.getByLabel(a.form.name).fill(name);
  await page.getByText(a.types.cash, { exact: true }).click();
  await page.getByText(currency, { exact: true }).click();
  await page.getByLabel(a.form.balance).fill(balance);
  await page.getByRole("button", { name: a.form.save }).click();
  await page.waitForURL((url) => url.pathname === "/accounts");
  await expect(page.getByText(name)).toBeVisible();
}

test("the accounts total converts a USD account at today's rate", async ({ page, request }) => {
  const today = todayInTimeZone(new Date(), "America/Bogota");
  const rate = await ensureCopRate(request, today);
  await signUpAndOnboard(page, request, `e2e-fx-${test.info().project.name}-${Date.now()}@example.test`);

  await createAccount(page, "Pesos e2e", "COP", "100k");
  await createAccount(page, "Dólares e2e", "USD", "100");

  // 100.000 COP + US$ 100 at today's rate.
  const usdInCop = convertMinor(
    minor(10_000n),
    "USD",
    "COP",
    new Map([["COP", { ratePerUsd: new D(rate.rate_per_usd), date: rate.date }]]),
  );
  if (!usdInCop) throw new Error("no conversion");
  const total = formatMoney(minor(10_000_000n + usdInCop.amount), "COP", "es-CO");

  await page.goto("/accounts");
  await expect(page.getByText(total, { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      format(a.totalConverted, { currencies: "USD", date: formatRateDate(rate.date, today, "es-CO") }),
    ),
  ).toBeVisible();
  await expect(page.getByText(format(a.totalExcludes, { currencies: "USD" }))).toBeHidden();
});
