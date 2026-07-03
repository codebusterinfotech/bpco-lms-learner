import { test, expect, type Page } from '@playwright/test';
import { TENANT, CENTRAL } from './helpers';

/**
 * Visual-regression baselines for the static auth screens (desktop).
 *
 * Baselines are committed alongside the specs and were generated on the dev
 * machine — regenerate after intentional UI changes with:
 *
 *   npm run e2e:update-snapshots
 *
 * The config allows a small pixel drift (font hinting differs per OS); a real
 * layout/colour break blows past that. Dynamic, login-gated screens (picker,
 * shell) are asserted structurally in the other specs, not snapshotted here.
 */
async function settle(page: Page): Promise<void> {
  // Drop focus so a stray input ring doesn't churn the baseline.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.waitForTimeout(150);
}

test.describe('Visual — auth screens', () => {
  test('tenant login', async ({ page }) => {
    await page.goto(`${TENANT}/login`);
    await settle(page);
    await expect(page).toHaveScreenshot('tenant-login.png', { fullPage: true });
  });

  test('central login', async ({ page }) => {
    await page.goto(`${CENTRAL}/login`);
    await settle(page);
    await expect(page).toHaveScreenshot('central-login.png', { fullPage: true });
  });

  test('tenant forgot password', async ({ page }) => {
    await page.goto(`${TENANT}/forgot-password`);
    await settle(page);
    await expect(page).toHaveScreenshot('tenant-forgot.png', { fullPage: true });
  });

  test('central forgot password', async ({ page }) => {
    await page.goto(`${CENTRAL}/forgot-password`);
    await settle(page);
    await expect(page).toHaveScreenshot('central-forgot.png', { fullPage: true });
  });

  test('reset password form', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password?token=abc123`);
    await settle(page);
    await expect(page).toHaveScreenshot('reset-form.png', { fullPage: true });
  });

  test('reset invalid link', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password`);
    await settle(page);
    await expect(page).toHaveScreenshot('reset-invalid.png', { fullPage: true });
  });

  test('tenant login with a Google error banner', async ({ page }) => {
    await page.goto(`${TENANT}/login?error=AUTH_GOOGLE_EMAIL_NOT_FOUND`);
    await expect(page.getByRole('alert')).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot('tenant-login-google-error.png', { fullPage: true });
  });
});
