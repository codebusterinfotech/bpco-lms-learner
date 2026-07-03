import { test, expect, type Page } from '@playwright/test';
import { TENANT, CENTRAL } from './helpers';

const newPw = (page: Page) => page.locator('input#new-password');
const confirmPw = (page: Page) => page.locator('input#confirm-password');
const submit = (page: Page) => page.getByRole('button', { name: 'Reset password' });
const rule = (page: Page, label: string) => page.locator('li.requirement', { hasText: label });

test.describe('Reset password', () => {
  test('renders the form with a live requirements checklist', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password?token=abc123`);
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    await expect(rule(page, 'At least 8 characters')).toBeVisible();
    await expect(submit(page)).toBeDisabled();
  });

  test('updates the checklist as the user types', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password?token=abc123`);
    await newPw(page).fill('abcdefgh'); // 8 letters, no digit
    await expect(rule(page, 'At least 8 characters')).toHaveClass(/satisfied/);
    await expect(rule(page, 'At least 1 letter')).toHaveClass(/satisfied/);
    await expect(rule(page, 'At least 1 number')).not.toHaveClass(/satisfied/);
  });

  test('flags a confirm mismatch and keeps submit disabled', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password?token=abc123`);
    await newPw(page).fill('Test1234');
    await confirmPw(page).fill('Test9999');
    await expect(page.getByText("Passwords don't match")).toBeVisible();
    await expect(submit(page)).toBeDisabled();
  });

  test('enables submit once all rules pass and confirm matches', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password?token=abc123`);
    await newPw(page).fill('Test1234');
    await confirmPw(page).fill('Test1234');
    await expect(submit(page)).toBeEnabled();
  });

  test('a valid reset shows success and returns to login (no auto-login)', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password?token=abc123`);
    await newPw(page).fill('NewPass123');
    await confirmPw(page).fill('NewPass123');
    await submit(page).click();
    await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible();
    await expect(page.getByText(/signed out of all other devices/i)).toBeVisible();
    // Bounces to /login after ~2s — never auto-logs-in.
    await expect(page).toHaveURL(`${TENANT}/login`, { timeout: 6_000 });
  });

  test('a missing token renders the invalid-link state', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password`);
    await expect(page.getByRole('heading', { name: 'This link is invalid or expired' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Request a new link' })).toBeVisible();
  });

  test('an expired token is rejected on submit', async ({ page }) => {
    await page.goto(`${TENANT}/reset-password?token=expired`);
    await newPw(page).fill('NewPass123');
    await confirmPw(page).fill('NewPass123');
    await submit(page).click();
    await expect(page.getByRole('heading', { name: 'This link is invalid or expired' })).toBeVisible();
  });

  test('renders the Elevity brand pill on the central origin', async ({ page }) => {
    await page.goto(`${CENTRAL}/reset-password?token=abc123`);
    // Central shows the Elevity brand pill in the card (distinct from the layout wordmark).
    await expect(page.locator('.brand-pill')).toContainText('Elevity Hub');
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  });
});
