import { test, expect } from '@playwright/test';
import { TENANT, CENTRAL, ACCOUNTS, loginTenant, fillAndSubmitLogin } from './helpers';

test.describe('Authenticated shell', () => {
  test('shows the tenant wordmark and an unread notification badge', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    // alice has 1 unread → badge + descriptive aria-label.
    const bell = page.getByRole('button', { name: 'Notifications, 1 unread' });
    await expect(bell).toBeVisible();
    await expect(bell.getByText('1')).toBeVisible();
    await expect(page.getByText('Acme Corp')).toBeVisible();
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
    await page.getByRole('button', { name: 'Account menu' }).click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByText(ACCOUNTS.alice.email)).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Log out' })).toBeVisible();
  });

  test('logs out and clears the session', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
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
