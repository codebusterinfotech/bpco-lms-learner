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
 * This file uses a tighter 0.5% pixel allowance than the config's 2% (LF51):
 * the white card on the off-white page is nearly the background colour, so at
 * 2% a blank page still matched a real one. Baselines are recorded and checked
 * on the dev machine only (skipped in CI), so font drift between OSes does not
 * apply. Dynamic, login-gated screens (picker, shell) are asserted
 * structurally in the other specs, not snapshotted here.
 */
const SHOT = { fullPage: true, maxDiffPixelRatio: 0.005 };

/**
 * Wait until the page is fully drawn before the picture is taken (LF51/LF66).
 * toHaveScreenshot passes if ANY frame matches, so a half-loaded frame used to
 * pass against stale baselines and the full page failed now and then.
 * The dev mock answers in-browser after ~450 ms, so "network idle" is not
 * enough: we wait for the heading, fonts and images, then for the page height
 * to stay the same for 800 ms.
 */
async function settle(page: Page): Promise<void> {
  await page.locator('h1').first().waitFor({ state: 'visible' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => Array.from(document.images).every((img) => img.complete));
  await page.evaluate(async () => {
    let last = -1;
    let same = 0;
    while (same < 4) {
      await new Promise((r) => setTimeout(r, 200));
      const h = document.documentElement.scrollHeight;
      same = h === last ? same + 1 : 0;
      last = h;
    }
  });
  // Drop focus so a stray input ring doesn't churn the baseline.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.waitForTimeout(150);
}

test.describe('Visual — auth screens', () => {
  test('tenant login', async ({ page }) => {
    await page.goto(`${TENANT}/login`);
    await settle(page);
    await expect(page).toHaveScreenshot('tenant-login.png', SHOT);
  });

  test('central login', async ({ page }) => {
    await page.goto(`${CENTRAL}/login`);
    await settle(page);
    await expect(page).toHaveScreenshot('central-login.png', SHOT);
  });

  test('tenant forgot password', async ({ page }) => {
    await page.goto(`${TENANT}/forgot-password`);
    await settle(page);
    await expect(page).toHaveScreenshot('tenant-forgot.png', SHOT);
  });

  test('central forgot password', async ({ page }) => {
    await page.goto(`${CENTRAL}/forgot-password`);
    await settle(page);
    await expect(page).toHaveScreenshot('central-forgot.png', SHOT);
  });

  test('reset password form', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password?token=abc123`);
    await settle(page);
    await expect(page).toHaveScreenshot('reset-form.png', SHOT);
  });

  test('reset invalid link', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password`);
    await settle(page);
    await expect(page).toHaveScreenshot('reset-invalid.png', SHOT);
  });

  test('tenant login with a Google error banner', async ({ page }) => {
    await page.goto(`${TENANT}/login?error=AUTH_GOOGLE_EMAIL_NOT_FOUND`);
    await expect(page.getByRole('alert')).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot('tenant-login-google-error.png', SHOT);
  });
});
