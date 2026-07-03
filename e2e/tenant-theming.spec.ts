import { test, expect, type Page } from '@playwright/test';
import { TENANT, GLOBEX, INITECH, ACCOUNTS, fillAndSubmitLogin } from './helpers';

/** Read the live tenant brand CSS variable applied by ThemeService from /me. */
async function tenantBrand(page: Page): Promise<string> {
  return (
    await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--color-tenant-brand'),
    )
  )
    .trim()
    .toLowerCase();
}

/**
 * Brand-flash guard. login() awaits /me before navigating, so the FIRST
 * authenticated paint already carries the tenant brand — there is no
 * baseline-orange → tenant-brand flash on the login first impression. These
 * read the brand synchronously right after landing (no polling): if login()
 * ever navigated before applying the brand, the read would catch the baseline
 * instead of the tenant colour and fail.
 *
 * acme's brand happens to equal the baseline orange, so globex (blue) and
 * initech (purple) are the meaningful guards.
 */
test.describe('Tenant theming — no brand flash on first paint', () => {
  test('acme paints its brand immediately', async ({ page }) => {
    await page.goto(`${TENANT}/login`);
    await fillAndSubmitLogin(page, ACCOUNTS.alice.email, ACCOUNTS.alice.password);
    await expect(page).toHaveURL(`${TENANT}/`);
    expect(await tenantBrand(page)).toContain('ea580c');
  });

  test('globex blue is applied on the first paint (no orange flash)', async ({ page }) => {
    await page.goto(`${GLOBEX}/login`);
    await fillAndSubmitLogin(page, ACCOUNTS.bob.email, ACCOUNTS.bob.password);
    await expect(page).toHaveURL(`${GLOBEX}/`);
    expect(await tenantBrand(page)).toContain('3b82f6');
  });

  test('initech purple is applied on the first paint (no orange flash)', async ({ page }) => {
    await page.goto(`${INITECH}/login`);
    await fillAndSubmitLogin(page, ACCOUNTS.peter.email, ACCOUNTS.peter.password);
    await expect(page).toHaveURL(`${INITECH}/`);
    // Also assert the rendered avatar itself is purple, not the orange baseline.
    expect(await tenantBrand(page)).toContain('7c3aed');
    const avatarBg = await page
      .locator('.avatar')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(avatarBg).toBe('rgb(124, 58, 237)'); // #7C3AED — never the #EA580C baseline
  });
});

test.describe('Cross-tenant session isolation', () => {
  test('an acme session does not authenticate the globex origin', async ({ page }) => {
    await page.goto(`${TENANT}/login`);
    await fillAndSubmitLogin(page, ACCOUNTS.alice.email, ACCOUNTS.alice.password);
    await expect(page).toHaveURL(`${TENANT}/`);
    // The session cookie is host-scoped — globex must not see it.
    await page.goto(`${GLOBEX}/`);
    await expect(page).toHaveURL(`${GLOBEX}/login`);
  });
});
