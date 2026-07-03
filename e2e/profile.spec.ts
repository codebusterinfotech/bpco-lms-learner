import { test, expect } from '@playwright/test';
import { TENANT, ACCOUNTS, loginTenant, gotoProfile, toastSummary } from './helpers';

/**
 * My Profile — `/profile` (Module 2). Reached through the topbar account menu.
 * alice carries the full set of profile fields (mobile, department, designation,
 * employee id, instructor + learner roles) so the read-only workspace block and
 * the role pills have something to assert.
 */
test.describe('My Profile', () => {
  test('prefills editable fields and shows the read-only workspace details', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await gotoProfile(page);

    await expect(page.getByRole('heading', { name: 'My Profile' })).toBeVisible();

    // Editable fields are prefilled from the cached /me.
    await expect(page.locator('input[formcontrolname="name"]')).toHaveValue('Alice Learner');
    await expect(page.locator('input[formcontrolname="mobile"]')).toHaveValue('+91 98765 43210');

    // Read-only workspace details the admin owns.
    await expect(page.getByText(ACCOUNTS.alice.email, { exact: true })).toBeVisible();
    await expect(page.getByText('Engineering', { exact: true })).toBeVisible();
    await expect(page.getByText('Senior Engineer', { exact: true })).toBeVisible();
    await expect(page.getByText('EMP-1024', { exact: true })).toBeVisible();

    // Role pills, admin-ranked first (Instructor before Learner).
    await expect(page.locator('.role-pill', { hasText: 'Instructor' })).toBeVisible();
    await expect(page.locator('.role-pill', { hasText: 'Learner' })).toBeVisible();

    // Pristine form → Save is disabled.
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  test('editing the name enables Save; a successful save toasts and syncs the topbar', async ({
    page,
  }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await gotoProfile(page);

    const save = page.getByRole('button', { name: 'Save changes' });
    await expect(save).toBeDisabled();

    await page.locator('input[formcontrolname="name"]').fill('Alicia Learner');
    await expect(save).toBeEnabled();
    await save.click();

    await expect(toastSummary(page)).toHaveText('Profile updated');
    // Topbar name reflects the saved value immediately (patchCachedUser).
    await expect(page.locator('.user-name')).toHaveText('Alicia Learner');
    // Form is pristine again → Save re-disabled.
    await expect(save).toBeDisabled();
  });

  test('editing then reverting the name is a no-op save with an info toast', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await gotoProfile(page);

    const name = page.locator('input[formcontrolname="name"]');
    await name.fill('Alice Learner Jr');
    await name.fill('Alice Learner'); // back to the original value → form is dirty, diff empty

    const save = page.getByRole('button', { name: 'Save changes' });
    await expect(save).toBeEnabled();
    await save.click();

    await expect(toastSummary(page)).toHaveText('No changes to save.');
  });

  test('an invalid mobile number surfaces an inline error and blocks saving', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await gotoProfile(page);

    await page.locator('input[formcontrolname="mobile"]').fill('not-a-number');
    await expect(page.getByText('Mobile number is invalid.')).toBeVisible();
    // An invalid field keeps the form invalid, so Save cannot be pressed.
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  test('navigating away from a dirty form prompts a discard confirmation', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await gotoProfile(page);

    await page.locator('input[formcontrolname="name"]').fill('Dirty Edit');

    // Try to leave via a sidebar link → CanDeactivate guard pops the modal.
    await page.getByRole('link', { name: 'Catalog' }).click();
    const modal = page.locator('.cd-modal');
    await expect(modal).toBeVisible();
    await expect(modal.getByText('Discard changes?')).toBeVisible();

    // "Keep editing" cancels the navigation.
    await modal.getByRole('button', { name: 'Keep editing' }).click();
    await expect(modal).toBeHidden();
    await expect(page).toHaveURL(`${TENANT}/profile`);

    // "Discard" lets the navigation through.
    await page.getByRole('link', { name: 'Catalog' }).click();
    await page.locator('.cd-modal').getByRole('button', { name: 'Discard' }).click();
    await expect(page).toHaveURL(`${TENANT}/catalog`);
  });
});
