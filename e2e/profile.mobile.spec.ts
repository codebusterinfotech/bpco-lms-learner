import { test, expect, type Page } from '@playwright/test';
import { TENANT, ACCOUNTS, loginTenant } from './helpers';

async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page should not overflow horizontally').toBeLessThanOrEqual(1);
}

/**
 * My Profile on a phone: reached via the bottom-nav Profile tab (there is no
 * topbar user menu on mobile). The page swaps in a full-width change-password
 * row and a bottom "Sign out" button that the desktop layout hides.
 */
test.describe('Mobile My Profile', () => {
  test('opens from the bottom nav, prefilled, with the mobile-only sign out', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);

    await page.locator('.bottom-nav .tab', { hasText: 'Profile' }).click();
    await expect(page).toHaveURL(`${TENANT}/profile`);

    await expect(page.getByRole('heading', { name: 'My Profile' })).toBeVisible();
    await expect(page.locator('input[formcontrolname="name"]')).toHaveValue('Alice Learner');

    // Mobile topbar has no user menu → the page exposes its own sign-out.
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();

    await expectNoHorizontalScroll(page);
  });

  test('the change-password row navigates to the change-password screen', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await page.locator('.bottom-nav .tab', { hasText: 'Profile' }).click();
    await expect(page).toHaveURL(`${TENANT}/profile`);

    await page.getByRole('link', { name: 'Change password' }).click();
    await expect(page).toHaveURL(`${TENANT}/profile/change-password`);
    await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});
