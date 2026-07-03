import { test, expect, type Page } from '@playwright/test';
import { TENANT, ACCOUNTS, loginTenant, gotoChangePassword, toastSummary } from './helpers';

const currentPw = (page: Page) => page.locator('input[formcontrolname="currentPassword"]');
const newPw = (page: Page) => page.locator('input[formcontrolname="newPassword"]');
const confirmPw = (page: Page) => page.locator('input[formcontrolname="confirmPassword"]');
const submit = (page: Page) => page.getByRole('button', { name: 'Update password' });
const req = (page: Page, label: string) => page.locator('.pw-req', { hasText: label });

/**
 * Change Password — `/profile/change-password` (Module 2). Reached from the
 * topbar account menu. The mock accepts alice's current password `Test1234` and
 * rejects anything else with an inline error (never a /login bounce).
 */
test.describe('Change password', () => {
  test('reflects the live requirements checklist and gates submit', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await gotoChangePassword(page);

    await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible();
    await expect(submit(page)).toBeDisabled();

    // 7 letters, no digit → only the "letter" rule is met.
    await newPw(page).fill('abcdefg');
    await expect(req(page, 'At least 8 characters')).not.toHaveClass(/met/);
    await expect(req(page, 'At least one letter')).toHaveClass(/met/);
    await expect(req(page, 'At least one number')).not.toHaveClass(/met/);

    // 8 chars + letter + digit → all three tick.
    await newPw(page).fill('abcdefg1');
    await expect(req(page, 'At least 8 characters')).toHaveClass(/met/);
    await expect(req(page, 'At least one letter')).toHaveClass(/met/);
    await expect(req(page, 'At least one number')).toHaveClass(/met/);

    // A non-empty confirm that differs flags a mismatch and keeps submit disabled.
    await confirmPw(page).fill('different1');
    await expect(page.getByText('Passwords do not match')).toBeVisible();
    await expect(submit(page)).toBeDisabled();

    // Fill the current password + matching confirm → submit unlocks.
    await currentPw(page).fill(ACCOUNTS.alice.password);
    await confirmPw(page).fill('abcdefg1');
    await expect(submit(page)).toBeEnabled();
  });

  test('a wrong current password shows an inline error and does NOT redirect to login', async ({
    page,
  }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await gotoChangePassword(page);

    await currentPw(page).fill('WrongPass9');
    await newPw(page).fill('NewPass123');
    await confirmPw(page).fill('NewPass123');
    await submit(page).click();

    await expect(page.getByText('Current password is incorrect.')).toBeVisible();
    // The session is still valid — the 401 must not bounce us to /login.
    await expect(page).toHaveURL(`${TENANT}/profile/change-password`);
  });

  test('a valid change toasts the session-revocation notice and returns to /profile', async ({
    page,
  }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await gotoChangePassword(page);

    await currentPw(page).fill(ACCOUNTS.alice.password);
    await newPw(page).fill('NewPass123');
    await confirmPw(page).fill('NewPass123');
    await submit(page).click();

    await expect(toastSummary(page)).toContainText('signed out from your other devices');
    await expect(page).toHaveURL(`${TENANT}/profile`);
  });
});
