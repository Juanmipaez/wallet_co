import { expect, test as setup } from "@playwright/test";

import { readSignInCode } from "./helpers/mailpit";
import { m } from "./helpers/messages";
import { AUTH_FILE, E2E_ACCOUNT, E2E_SECOND_ACCOUNT } from "./helpers/paths";

/**
 * Signs up a brand-new user through the real login page (email + code),
 * completes the welcome step and creates two accounts. Every run gets its own
 * user, so tests never depend on leftover data.
 */
setup("sign up, onboard and create the accounts", async ({ page, request }) => {
  const email = `e2e-${Date.now()}@example.test`;

  await page.goto("/login");
  await page.getByLabel(m.login.emailLabel).fill(email);
  await page.getByRole("button", { name: m.login.sendCode }).click();
  await expect(page.getByRole("heading", { name: m.login.codeTitle })).toBeVisible();

  const code = await readSignInCode(request, email);
  // Six digits auto-submit the code.
  await page.getByRole("textbox").fill(code);

  // A new user gets the welcome step (it may render without a URL change).
  const name = page.getByLabel(m.welcome.nameLabel);
  await name.fill("E2E");
  await page.getByRole("button", { name: m.welcome.submit }).click();
  await expect(name).toBeHidden();

  // The first one is the default account in quick-add; the second is for transfers.
  for (const [accountName, balance] of [
    [E2E_ACCOUNT, "500k"],
    [E2E_SECOND_ACCOUNT, "0"],
  ] as const) {
    await page.goto("/accounts/new");
    await page.getByLabel(m.accounts.form.name).fill(accountName);
    await page.getByText(m.accounts.types.cash, { exact: true }).click();
    await page.getByLabel(m.accounts.form.balance).fill(balance);
    await page.getByRole("button", { name: m.accounts.form.save }).click();
    await page.waitForURL((url) => url.pathname === "/accounts");
    await expect(page.getByText(accountName)).toBeVisible();
  }

  await page.context().storageState({ path: AUTH_FILE });
});
