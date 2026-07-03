import { test, expect } from '@playwright/test';
import { TENANT, CENTRAL, emailInput } from './helpers';

test.describe('Forgot password', () => {
  test('renders the tenant pill on a tenant subdomain', async ({ page }) => {
    await page.goto(`${TENANT}/forgot-password`);
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
    await expect(page.getByText('Acme', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send reset link' })).toBeVisible();
  });

  test('renders the Elevity brand pill on the central origin', async ({ page }) => {
    await page.goto(`${CENTRAL}/forgot-password`);
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
    // Central shows the Elevity brand pill in the card (distinct from the layout wordmark).
    await expect(page.locator('.brand-pill')).toContainText('Elevity Hub');
  });

  test('requires an email', async ({ page }) => {
    await page.goto(`${TENANT}/forgot-password`);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByText('Please enter your email address.')).toBeVisible();
  });

  test('rejects a malformed email', async ({ page }) => {
    await page.goto(`${TENANT}/forgot-password`);
    await emailInput(page).fill('nope');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByText('Please enter a valid email address.')).toBeVisible();
  });

  test('shows a generic anti-enumeration success state', async ({ page }) => {
    await page.goto(`${TENANT}/forgot-password`);
    await emailInput(page).fill('anyone@acme.test');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expect(page.getByText(/If an account exists for that email/i)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to sign in' })).toBeVisible();
  });

  test('"Try again" returns to the form', async ({ page }) => {
    await page.goto(`${TENANT}/forgot-password`);
    await emailInput(page).fill('anyone@acme.test');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
  });

  test('back link returns to login', async ({ page }) => {
    await page.goto(`${TENANT}/forgot-password`);
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await expect(page).toHaveURL(`${TENANT}/login`);
  });
});
