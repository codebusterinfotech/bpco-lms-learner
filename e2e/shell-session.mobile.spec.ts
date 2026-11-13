import { test, expect, type Page } from '@playwright/test';
import { ACCOUNTS, loginTenant } from './helpers';

/** No screen may scroll the body horizontally on a phone. */
async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page should not overflow horizontally').toBeLessThanOrEqual(1);
}

/**
 * Module 2 mobile shell: the sidebar + topbar user menu collapse into a fixed
 * 4-tab bottom nav. The signed-in home body still renders above it.
 */
test.describe('Mobile app shell', () => {
  test('shows the bottom nav with the four tabs and hides the desktop user menu', async ({
    page,
  }) => {
    await loginTenant(page, ACCOUNTS.alice);

    const bottomNav = page.locator('.bottom-nav');
    await expect(bottomNav).toBeVisible();
    await expect(bottomNav.locator('.tab', { hasText: 'Home' })).toBeVisible();
    await expect(bottomNav.locator('.tab', { hasText: 'Courses' })).toBeVisible();
    // Search (Coming soon only) is hidden; Certificates shows when of use (mock: yes). User 2026-11-14.
    await expect(bottomNav.locator('.tab', { hasText: 'Search' })).toHaveCount(0);
    await expect(bottomNav.locator('.tab', { hasText: 'Certificates' })).toBeVisible();
    await expect(bottomNav.locator('.tab', { hasText: 'Profile' })).toBeVisible();

    // The desktop user-pill menu is not shown on the mobile topbar.
    await expect(page.locator('.user')).toBeHidden();

    // On the home route the Home tab is the active one.
    await expect(page.locator('.tab.is-active')).toHaveText('Home');

    await expectNoHorizontalScroll(page);
  });

  test('tapping the Courses tab activates it and navigates', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await page.locator('.bottom-nav .tab', { hasText: 'Courses' }).click();
    await expect(page.locator('.tab.is-active')).toHaveText('Courses');
    await expectNoHorizontalScroll(page);
  });
});
