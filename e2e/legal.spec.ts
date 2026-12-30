import { expect, test } from "@playwright/test";

import { APP_NAME } from "@/config/app";
import { format, getMessages } from "@/lib/i18n";

import { m } from "./helpers/messages";

const l = m.legal;
const en = getMessages("en").legal;

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("reads the privacy policy without signing in", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole("heading", { level: 1, name: l.privacy.title })).toBeVisible();
    await expect(page.getByText(/Ley 1581 de 2012/)).toBeVisible();
    for (const section of l.privacy.sections) {
      await expect(page.getByRole("heading", { level: 2, name: section.title, exact: true })).toBeVisible();
    }
  });

  test("reads the terms without signing in", async ({ page }) => {
    await page.goto("/terms");
    await expect(page).toHaveURL(/\/terms$/);
    await expect(page.getByRole("heading", { level: 1, name: l.terms.title })).toBeVisible();
  });

  test("opens both pages from the login screen", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: l.privacyLink }).click();
    await expect(page.getByRole("heading", { level: 1, name: l.privacy.title })).toBeVisible();

    await page.getByRole("link", { name: l.termsLink }).click();
    await expect(page.getByRole("heading", { level: 1, name: l.terms.title })).toBeVisible();

    // Back to the app: signed out, that's the login page.
    await page.getByRole("link", { name: format(l.back, { app: APP_NAME }) }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("switches between Spanish and English", async ({ page }) => {
    await page.goto("/privacy");
    await page.getByRole("link", { name: l.switchLanguage }).click();
    await expect(page).toHaveURL(/\/privacy\/en$/);
    await expect(page.getByRole("heading", { level: 1, name: en.privacy.title })).toBeVisible();
    await expect(page.getByText(en.translationNote)).toBeVisible();

    await page.getByRole("link", { name: en.switchLanguage }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole("heading", { level: 1, name: l.privacy.title })).toBeVisible();
  });
});

test("opens the privacy policy from Settings", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("link", { name: new RegExp(m.settings.legal) }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1, name: l.privacy.title })).toBeVisible();
});
