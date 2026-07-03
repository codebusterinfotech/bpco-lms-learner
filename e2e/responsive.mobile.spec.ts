import { test, expect, type Page } from '@playwright/test';
import { TENANT, CENTRAL, ACCOUNTS, fillAndSubmitLogin } from './helpers';

/** No screen may scroll the body horizontally on a phone. */
async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'page should not overflow horizontally').toBeLessThanOrEqual(1);
}

test.describe('Mobile layout', () => {
  test('tenant login fits the viewport', async ({ page }) => {
    await page.goto(`${TENANT}/login`);
    await expect(page.getByRole('heading', { name: 'Acme' })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test('central login fits the viewport', async ({ page }) => {
    await page.goto(`${CENTRAL}/login`);
    await expect(page.getByRole('heading', { name: 'Sign in to Elevity Hub' })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test('reset password fits the viewport', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password?token=abc123`);
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test('forgot password fits the viewport', async ({ page }) => {
    await page.goto(`${TENANT}/forgot-password`);
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test('the workspace picker stacks cards', async ({ page }) => {
    await page.goto(`${CENTRAL}/login`);
    await fillAndSubmitLogin(page, ACCOUNTS.bob.email, ACCOUNTS.bob.password);
    await expect(page.getByRole('heading', { name: 'Choose your workspace' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Acme Corp/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Globex Industries/ })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test('mobile login lands on the shell', async ({ page }) => {
    await page.goto(`${TENANT}/login`);
    await fillAndSubmitLogin(page, ACCOUNTS.alice.email, ACCOUNTS.alice.password);
    await expect(page).toHaveURL(`${TENANT}/`);
    await expect(page.getByRole('heading', { name: "You're signed in" })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});
