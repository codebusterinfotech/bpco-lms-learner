import { test, expect, type Page } from '@playwright/test';
import { TENANT, GLOBEX, ACCOUNTS, loginTenant, toastSummary, expectLibraryHome } from './helpers';

const invitePw = (page: Page) => page.locator('input#invite-password');
const inviteConfirm = (page: Page) => page.locator('input#invite-confirm');
const activate = (page: Page) => page.getByRole('button', { name: 'Activate account' });

/** Read the live tenant brand CSS var applied by the invite preview. */
async function tenantBrand(page: Page): Promise<string> {
  return (
    await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--color-tenant-brand'),
    )
  )
    .trim()
    .toLowerCase();
}

/**
 * Accept Invite — `/accept-invite?token=…` (Module 2, UNAUTHENTICATED). Any token
 * that isn't a fixture error code previews a valid invite for "John Newjoiner".
 * These do NOT pre-login except the signed-in guard test.
 */
test.describe('Accept invite', () => {
  test('a valid token previews the invite with role pills and a password form', async ({
    page,
  }) => {
    await page.goto(`${TENANT}/accept-invite?token=welcome1`);

    await expect(page.getByRole('heading', { name: "You've been invited" })).toBeVisible();
    await expect(page.locator('.invite-tenant-name')).toHaveText('Acme Corp');
    await expect(page.getByText('John Newjoiner')).toBeVisible();
    await expect(page.getByText('Priya Vora')).toBeVisible();

    await expect(page.locator('.role-pill', { hasText: 'Instructor' })).toBeVisible();
    await expect(page.locator('.role-pill', { hasText: 'Learner' })).toBeVisible();

    await expect(invitePw(page)).toBeVisible();
    await expect(inviteConfirm(page)).toBeVisible();
    await expect(activate(page)).toBeDisabled();
  });

  const errorCases = [
    { token: 'expired', heading: 'This invite has expired', variant: 'warn', cta: false },
    { token: 'used', heading: 'This invite has already been used', variant: 'info', cta: true },
    { token: 'invalidated', heading: 'This invite link is no longer valid', variant: 'warn', cta: false },
    { token: 'invalid', heading: 'Invalid invite link', variant: 'danger', cta: false },
  ] as const;

  for (const c of errorCases) {
    test(`the "${c.token}" token renders the ${c.variant} error state`, async ({ page }) => {
      await page.goto(`${TENANT}/accept-invite?token=${c.token}`);
      await expect(page.getByRole('heading', { name: c.heading })).toBeVisible();
      await expect(page.locator(`.status-icon--${c.variant}`)).toBeVisible();
      if (c.cta) {
        const signIn = page.getByRole('link', { name: 'Sign in' });
        await expect(signIn).toBeVisible();
        // routerLink renders a same-origin relative href.
        await expect(signIn).toHaveAttribute('href', '/login');
      }
    });
  }

  test('a missing token renders the invalid-token error', async ({ page }) => {
    await page.goto(`${TENANT}/accept-invite`);
    await expect(page.getByRole('heading', { name: 'Invalid invite link' })).toBeVisible();
    await expect(page.locator('.status-icon--danger')).toBeVisible();
  });

  test('happy path: activating the account lands on home with a welcome toast', async ({ page }) => {
    await page.goto(`${TENANT}/accept-invite?token=welcome1`);
    await invitePw(page).fill(ACCOUNTS.alice.password);
    await inviteConfirm(page).fill(ACCOUNTS.alice.password);
    await expect(activate(page)).toBeEnabled();
    await activate(page).click();

    await expect(page).toHaveURL(`${TENANT}/`);
    await expectLibraryHome(page);
    await expect(toastSummary(page)).toHaveText('Welcome to Acme Corp!');
  });

  test('SEC56 someone who already has 2FA on: accepting goes to the sign-in code step first', async ({ page }) => {
    await page.goto(`${TENANT}/accept-invite?token=tfa-existing`);
    await invitePw(page).fill(ACCOUNTS.alice.password);
    await inviteConfirm(page).fill(ACCOUNTS.alice.password);
    await activate(page).click();

    // The sign-in page reads ?twofa= and then drops it from the address.
    await expect(page).toHaveURL(new RegExp(`^${TENANT}/login`));
    await expect(page.getByRole('heading', { name: 'Two-factor authentication' })).toBeVisible();
  });

  test('the invite preview applies the tenant brand to the activate button (globex)', async ({
    page,
  }) => {
    await page.goto(`${GLOBEX}/accept-invite?token=welcome1`);
    await expect(page.locator('.invite-tenant-name')).toHaveText('Globex Industries');
    expect(await tenantBrand(page)).toContain('3b82f6');

    // Fill a valid password so the button leaves its disabled (grey) state.
    await invitePw(page).fill(ACCOUNTS.alice.password);
    await inviteConfirm(page).fill(ACCOUNTS.alice.password);
    await expect(activate(page)).toBeEnabled();
    // The button has a 150ms background transition as it leaves the disabled
    // grey; poll until it settles on the tenant brand (#3B82F6).
    await expect
      .poll(() => activate(page).evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe('rgb(59, 130, 246)');
  });

  test('an already signed-in visitor sees the preview with a warning + sign-out', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await page.goto(`${TENANT}/accept-invite?token=welcome1`);

    // The invite preview still renders (not a full-screen replacement)…
    await expect(page.getByRole('heading', { name: "You've been invited" })).toBeVisible();
    // …behind a warning banner naming the signed-in user…
    await expect(page.getByText(/You're signed in as/)).toBeVisible();
    // …with the activation form disabled and a sign-out offered.
    await expect(page.getByRole('button', { name: 'Activate account' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });
});
