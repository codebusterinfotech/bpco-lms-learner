import { test, expect, type Page } from '@playwright/test';
import { CENTRAL, TENANT, GLOBEX, ACCOUNTS, fillAndSubmitLogin } from './helpers';

/** Central login as the multi-tenant user, landing on the picker. */
async function openPicker(page: Page): Promise<void> {
  await page.goto(`${CENTRAL}/login`);
  await fillAndSubmitLogin(page, ACCOUNTS.bob.email, ACCOUNTS.bob.password);
  await expect(page).toHaveURL(`${CENTRAL}/workspace-picker`);
  await expect(page.getByRole('heading', { name: 'Choose your workspace' })).toBeVisible();
}

test.describe('Workspace picker', () => {
  test('lists every workspace with its URL and the signed-in email', async ({ page }) => {
    await openPicker(page);
    await expect(page.getByRole('button', { name: /Acme Corp/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Globex Industries/ })).toBeVisible();
    await expect(page.getByText('acme.localtest.me')).toBeVisible();
    await expect(page.getByText('globex.localtest.me')).toBeVisible();
    await expect(page.getByText(ACCOUNTS.bob.email)).toBeVisible();
  });

  test('selecting acme completes the exchange on the acme origin', async ({ page }) => {
    await openPicker(page);
    await page.getByRole('button', { name: /Acme Corp/ }).click();
    await expect(page).toHaveURL(`${TENANT}/`, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: "You're signed in" })).toBeVisible();
  });

  test('selecting globex completes the exchange on the globex origin', async ({ page }) => {
    await openPicker(page);
    await page.getByRole('button', { name: /Globex Industries/ }).click();
    await expect(page).toHaveURL(`${GLOBEX}/`, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: "You're signed in" })).toBeVisible();
  });

  test('a reload fails fast to /login (single-use token is not re-hydrated)', async ({ page }) => {
    await openPicker(page);
    await page.reload();
    await expect(page).toHaveURL(`${CENTRAL}/login`);
  });

  test('a direct visit without navigation state bounces to /login', async ({ page }) => {
    await page.goto(`${CENTRAL}/workspace-picker`);
    await expect(page).toHaveURL(`${CENTRAL}/login`);
  });

  test('"Use a different email" returns to central login', async ({ page }) => {
    await openPicker(page);
    await page.getByRole('link', { name: 'Use a different email' }).click();
    await expect(page).toHaveURL(`${CENTRAL}/login`);
  });
});
