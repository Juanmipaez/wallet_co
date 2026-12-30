import { expect, type APIRequestContext, type Page } from "@playwright/test";

import { readSignInCode } from "./mailpit";
import { m } from "./messages";

/**
 * Signs up a brand-new user through the real login page (email + code) and
 * stops at the welcome step, which may render without a URL change.
 */
export async function signUp(page: Page, request: APIRequestContext, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(m.login.emailLabel).fill(email);
  await page.getByRole("button", { name: m.login.sendCode }).click();
  await expect(page.getByRole("heading", { name: m.login.codeTitle })).toBeVisible();

  const code = await readSignInCode(request, email);
  // Six digits auto-submit the code.
  await page.getByRole("textbox").fill(code);
}

/**
 * Signs up a brand-new user, completes the welcome step with the defaults
 * (the browser's language, base currency COP) and skips the first-accounts
 * step (#74), ending on Home with no accounts. Expects an es-CO browser, the
 * projects' default. `name` is what the home greeting shows.
 */
export async function signUpAndOnboard(
  page: Page,
  request: APIRequestContext,
  email: string,
  name = "E2E",
): Promise<void> {
  await signUp(page, request, email);

  const nameField = page.getByLabel(m.welcome.nameLabel);
  await nameField.fill(name);
  await page.getByRole("button", { name: m.welcome.submit }).click();
  await expect(nameField).toBeHidden();
  await skipPresetAccounts(page);
}

/** The first-accounts step after the welcome screen (#74): "skip for now", then Home. */
export async function skipPresetAccounts(page: Page, messages = m): Promise<void> {
  await expect(page.getByRole("heading", { name: messages.welcomeAccounts.title })).toBeVisible();
  await page.getByRole("link", { name: messages.welcomeAccounts.skip }).click();
  await page.waitForURL((url) => url.pathname === "/");
}
