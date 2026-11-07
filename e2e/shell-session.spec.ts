import { test, expect } from '@playwright/test';
import { TENANT, CENTRAL, ACCOUNTS, loginTenant, fillAndSubmitLogin } from './helpers';

test.describe('Authenticated shell', () => {
  test('shows the product wordmark, tenant workspace pill, and an unread badge', async ({
    page,
  }) => {
    await loginTenant(page, ACCOUNTS.alice);
    // Module 2 shell: the sidebar brand is the PRODUCT name (never the tenant)…
    await expect(page.locator('.sidebar .brand-name')).toHaveText('ElevityHub');
    // …while the TENANT name lives in the topbar workspace pill.
    await expect(page.locator('.workspace-name')).toHaveText('Acme Corp');
    // alice has 3 unread (notification fixtures ntf-1/2/3) → badge + aria-label.
    const bell = page.getByRole('button', { name: 'Notifications, 3 unread' });
    await expect(bell).toBeVisible();
    await expect(bell.locator('.badge')).toHaveText('3');
  });

  test('LF20: the sidebar has no "Need help?" card with a placeholder contact', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await expect(page.locator('.sidebar .brand-name')).toBeVisible();
    // The card linked every learner to support@example.com; it is removed (user 2026-11-07).
    await expect(page.getByRole('complementary', { name: 'Need help?' })).toHaveCount(0);
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  });

  test('shows no badge for a user with zero unread', async ({ page }) => {
    await page.goto(`${TENANT}/login`);
    await fillAndSubmitLogin(page, ACCOUNTS.single.email, ACCOUNTS.single.password);
    await expect(page).toHaveURL(`${TENANT}/`);
    await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /unread/ })).toHaveCount(0);
  });

  test('opens the profile menu with the user identity', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    // The Module 2 topbar user-pill is named by the user's name (avatar/chevron
    // are aria-hidden); clicking it opens the account menu.
    await page.locator('.user-pill').click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByText(ACCOUNTS.alice.email)).toBeVisible();
    // New menu items: My Profile, Change Password, and a "Sign out" button.
    await expect(menu.getByRole('menuitem', { name: 'My Profile' })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Change Password' })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Sign out' })).toBeVisible();
  });

  test('logs out and clears the session', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await page.locator('.user-pill').click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(`${TENANT}/login`);
    // Session is gone: hitting the guarded root bounces back to login.
    await page.goto(`${TENANT}/`);
    await expect(page).toHaveURL(`${TENANT}/login`);
  });
});

test.describe('Route guard', () => {
  test('an unauthenticated tenant deep-link redirects to login', async ({ page }) => {
    await page.goto(`${TENANT}/`);
    await expect(page).toHaveURL(`${TENANT}/login`);
  });

  test('an unauthenticated central deep-link redirects to login', async ({ page }) => {
    await page.goto(`${CENTRAL}/`);
    await expect(page).toHaveURL(`${CENTRAL}/login`);
  });

  test('an unknown route falls back to the guarded root → login', async ({ page }) => {
    await page.goto(`${TENANT}/some/deep/unknown/path`);
    await expect(page).toHaveURL(`${TENANT}/login`);
  });
});
