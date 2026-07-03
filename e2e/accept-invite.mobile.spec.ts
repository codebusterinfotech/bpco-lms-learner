import { test, expect, type Page } from '@playwright/test';
import { TENANT } from './helpers';

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page should not overflow horizontally').toBeLessThanOrEqual(1);
}

/** Accept-invite is a pre-auth AuthLayout card — verify it fits a phone. */
test.describe('Mobile accept invite', () => {
  test('the valid invite preview fits the viewport', async ({ page }) => {
    await page.goto(`${TENANT}/accept-invite?token=welcome1`);
    await expect(page.getByRole('heading', { name: "You've been invited" })).toBeVisible();
    await expect(page.locator('input#invite-password')).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test('a token error state fits the viewport', async ({ page }) => {
    await page.goto(`${TENANT}/accept-invite?token=expired`);
    await expect(page.getByRole('heading', { name: 'This invite has expired' })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});
