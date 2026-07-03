import { test, expect, type Page } from '@playwright/test';
import { TENANT, GLOBEX, ACCOUNTS, fillAndSubmitLogin } from './helpers';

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

test.describe('Tenant theming', () => {
  // The brand color is applied from /me, which login() loads in the background
  // after navigating to the shell — so poll until it lands rather than reading
  // the pre-/me baseline.
  test('applies acme orange after login', async ({ page }) => {
    await page.goto(`${TENANT}/login`);
    await fillAndSubmitLogin(page, ACCOUNTS.alice.email, ACCOUNTS.alice.password);
    await expect(page).toHaveURL(`${TENANT}/`);
    await expect.poll(() => tenantBrand(page), { timeout: 5_000 }).toContain('ea580c');
  });

  test('applies globex blue for a different tenant', async ({ page }) => {
    await page.goto(`${GLOBEX}/login`);
    await fillAndSubmitLogin(page, ACCOUNTS.bob.email, ACCOUNTS.bob.password);
    await expect(page).toHaveURL(`${GLOBEX}/`);
    await expect.poll(() => tenantBrand(page), { timeout: 5_000 }).toContain('3b82f6');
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
