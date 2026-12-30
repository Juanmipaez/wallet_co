import { expect, test } from "@playwright/test";

import { m } from "./helpers/messages";
import { DEV_INVITE_CODE } from "./helpers/paths";
import { signUp } from "./helpers/sign-up";

const w = m.welcome;

// Its own brand-new user: the shared one has already redeemed a code.
test.use({ storageState: { cookies: [], origins: [] } });

test("a new user needs a valid invite code to get past the welcome step (#76)", async ({
  page,
  request,
}, testInfo) => {
  await signUp(page, request, `e2e-invite-${testInfo.project.name}-${Date.now()}@example.test`);

  // Until a code is redeemed, the app sends them back to the welcome step.
  await page.goto("/accounts");
  await expect(page).toHaveURL(/\/welcome$/);

  const code = page.getByLabel(w.codeLabel);
  const submit = page.getByRole("button", { name: w.submit });
  await page.getByLabel(w.nameLabel).fill("Invitada");

  // Continue stays off until there's a code.
  await expect(submit).toBeDisabled();

  for (const [typed, error] of [
    ["NO-EXISTE-123", w.errors.invalidCode],
    ["E2E-EXPIRED", w.errors.codeExpired],
    ["e2e-used-up", w.errors.codeUsedUp],
  ] as const) {
    await code.fill(typed);
    await submit.click();
    await expect(page.getByRole("alert").filter({ hasText: error })).toBeVisible();
    await expect(code).toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL(/\/welcome$/);
  }

  await code.fill(DEV_INVITE_CODE.toLowerCase());
  await submit.click();
  await expect(page.getByLabel(w.nameLabel)).toBeHidden();
  await expect(page).toHaveURL(/\/$/);

  // Done: the welcome step doesn't come back.
  await page.goto("/welcome");
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/accounts");
  await expect(page).toHaveURL(/\/accounts$/);
});
