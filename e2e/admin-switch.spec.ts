import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { TENANT, ACCOUNTS, loginTenant } from './helpers';

// The service worker must leave /admin and /api to the server (user 2026-10-30): with only
// "!/admin/**", /admin without the slash got the learner page, so "Open workspace" from the
// portal landed on the learner for anyone who had loaded the learner app before.
test('service worker leaves /admin and /api alone, with and without the slash', () => {
  const { navigationUrls } = JSON.parse(readFileSync('ngsw-config.json', 'utf8'));
  for (const url of ['!/admin', '!/admin/**', '!/api', '!/api/**']) expect(navigationUrls).toContain(url);
});

test('a plain learner has no "Switch to admin"', async ({ page }) => {
  await loginTenant(page, ACCOUNTS.single);
  await expect(page.locator('.side-nav')).toBeVisible();
  await expect(page.getByTestId('switch-to-admin')).toHaveCount(0);
});

test('a role the admin app lets in sees "Switch to admin", pointing at the admin app', async ({ page }) => {
  await loginTenant(page, ACCOUNTS.alice); // an instructor
  await expect(page.getByTestId('switch-to-admin')).toHaveAttribute('href', '/admin/');
});

test('signing out still reaches the sign-in form', async ({ page }) => {
  await loginTenant(page, ACCOUNTS.alice);
  await page.locator('.user-pill').click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(`${TENANT}/login`);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
});
