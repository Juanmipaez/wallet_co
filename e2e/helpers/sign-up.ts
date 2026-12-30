import { expect, type APIRequestContext, type Page } from "@playwright/test";

import { readSignInCode } from "./mailpit";
import { m } from "./messages";
import { DEV_INVITE_CODE } from "./paths";

/**
 * Signs up a brand-new user through the real login page (email + code) and
 * stops at the welcome step.
 */
export async function signUp(page: Page, request: APIRequestContext, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel(m.login.emailLabel).fill(email);
  await page.getByRole("button", { name: m.login.sendCode }).click();
  await expect(page.getByRole("heading", { name: m.login.codeTitle })).toBeVisible();

  const code = await readSignInCode(request, email);
  // Six digits auto-submit the code.
  await page.getByRole("textbox").fill(code);

  // A new user gets the welcome step (it may render without a URL change).
  await expect(page.getByLabel(m.welcome.nameLabel)).toBeVisible();
}

/**
 * Signs up a brand-new user and completes the welcome step with the seed's
 * invite code and the defaults (base currency COP).
 * `name` is the display name the home greeting shows.
 */
export async function signUpAndOnboard(
  page: Page,
  request: APIRequestContext,
  email: string,
  name = "E2E",
): Promise<void> {
  await signUp(page, request, email);

  const nameField = page.getByLabel(m.welcome.nameLabel);
  await page.getByLabel(m.welcome.codeLabel).fill(DEV_INVITE_CODE);
  await nameField.fill(name);
  await page.getByRole("button", { name: m.welcome.submit }).click();
  await expect(nameField).toBeHidden();
}
