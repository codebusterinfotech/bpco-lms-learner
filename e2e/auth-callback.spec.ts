import { test, expect } from '@playwright/test';
import { TENANT, CENTRAL } from './helpers';

/**
 * The happy path (valid exchange token → home) is covered end-to-end by the
 * central single-tenant and workspace-picker specs, which both route through
 * /auth/callback with a freshly minted token. These tests pin the guard and
 * failure branches, which are otherwise unreachable.
 */
test.describe('Auth callback', () => {
  test('a missing exchange token redirects to local login', async ({ page }) => {
    await page.goto(`${TENANT}/auth/callback`);
    await expect(page).toHaveURL(`${TENANT}/login`);
  });

  test('a tampered token toasts and returns to central login', async ({ page }) => {
    await page.goto(`${TENANT}/auth/callback?exchange=totally-bogus`);
    // The exchange fails; the user came from central, so we send them back there
    // (cross-origin full-page nav) after a brief toast.
    await expect(page.getByText('Sign-in expired')).toBeVisible();
    await expect(page).toHaveURL(`${CENTRAL}/login`, { timeout: 6_000 });
  });
});
