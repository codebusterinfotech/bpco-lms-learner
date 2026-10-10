import { test, expect } from '@playwright/test';
import {
  TENANT,
  CENTRAL,
  ACCOUNTS,
  WRONG_PASSWORD,
  emailInput,
  passwordInput,
  signInButton,
  fillAndSubmitLogin,
  expectLibraryHome,
} from './helpers';

test.describe('Tenant login', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`${TENANT}/login`);
  });

  test('renders the tenant-branded login card', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Acme' })).toBeVisible();
    await expect(page.getByText('Sign in to continue your learning')).toBeVisible();
    await expect(emailInput(page)).toBeVisible();
    await expect(passwordInput(page)).toBeVisible();
    await expect(signInButton(page)).toBeVisible();
    await expect(page.getByRole('link', { name: /Sign in with Google/ })).toBeVisible();
  });

  test('shows both field errors on empty submit', async ({ page }) => {
    await signInButton(page).click();
    await expect(page.getByText('Email is required.')).toBeVisible();
    await expect(page.getByText('Password is required.')).toBeVisible();
    await expect(page).toHaveURL(`${TENANT}/login`);
  });

  test('rejects a malformed email', async ({ page }) => {
    await emailInput(page).fill('not-an-email');
    await passwordInput(page).fill(ACCOUNTS.alice.password);
    await signInButton(page).click();
    await expect(page.getByText('Enter a valid email address.')).toBeVisible();
  });

  test('signs a valid learner in and lands on the shell', async ({ page }) => {
    await fillAndSubmitLogin(page, ACCOUNTS.alice.email, ACCOUNTS.alice.password);
    await expect(page).toHaveURL(`${TENANT}/`);
    await expectLibraryHome(page);
    // M4's personalized library home no longer prints the raw email inline (it
    // lives in the account menu — covered by shell-session "opens the profile
    // menu"). Landing on the greeting home at the tenant URL proves an
    // authenticated session.
  });

  test('shows a generic banner for invalid credentials', async ({ page }) => {
    await fillAndSubmitLogin(page, ACCOUNTS.alice.email, WRONG_PASSWORD);
    await expect(page.getByRole('alert').getByText(/Invalid email or password/i)).toBeVisible();
    await expect(page).toHaveURL(`${TENANT}/login`);
  });

  test('a failed-login lock shows the reset CTA', async ({ page }) => {
    await fillAndSubmitLogin(page, ACCOUNTS.locked.email, ACCOUNTS.locked.password);
    const alert = page.getByRole('alert');
    await expect(alert).toContainText(/temporarily locked/i);
    const cta = page.getByRole('link', { name: 'Reset my password' });
    await expect(cta).toBeVisible();
    await cta.click();
    await expect(page).toHaveURL(`${TENANT}/forgot-password`);
  });

  test('an admin lock shows no reset CTA', async ({ page }) => {
    await fillAndSubmitLogin(page, ACCOUNTS.adminLocked.email, ACCOUNTS.adminLocked.password);
    const alert = page.getByRole('alert');
    await expect(alert).toContainText(/contact your administrator/i);
    await expect(page.getByRole('link', { name: 'Reset my password' })).toHaveCount(0);
  });

  test('a deactivated account is told to contact an admin', async ({ page }) => {
    await fillAndSubmitLogin(page, ACCOUNTS.off.email, ACCOUNTS.off.password);
    await expect(page.getByRole('alert')).toContainText(/deactivated/i);
  });

  test('the Google button is a full-page anchor, not a fetch', async ({ page }) => {
    const google = page.getByRole('link', { name: /Sign in with Google/ });
    // Must navigate the whole page to the backend initiate endpoint (never XHR),
    // on app., where Google returns for every workspace (BP-2.4).
    await expect(google).toHaveAttribute('href', `${TENANT.replace('//acme.', '//app.')}/api/v1/auth/google/initiate?from=acme`);
  });

  test('a Google ?error surfaces a banner, cleans the URL, and dismisses', async ({ page }) => {
    await page.goto(`${TENANT}/login?error=AUTH_GOOGLE_EMAIL_NOT_FOUND`);
    const alert = page.getByRole('alert');
    await expect(alert.getByText('Google sign-in failed')).toBeVisible();
    await expect(alert).toContainText(/No ElevityHub account for this Google email/i);
    // ?error is stripped so a reload doesn't re-show it.
    await expect(page).toHaveURL(`${TENANT}/login`);
    await alert.getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('an unknown ?error falls back to a generic message', async ({ page }) => {
    await page.goto(`${TENANT}/login?error=SOMETHING_WEIRD`);
    await expect(page.getByRole('alert')).toContainText(/Sign-in failed\. Please try again\./i);
  });

  test('toggles password visibility', async ({ page }) => {
    await passwordInput(page).fill('hunter2');
    await expect(passwordInput(page)).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(passwordInput(page)).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(passwordInput(page)).toHaveAttribute('type', 'password');
  });

  test('links to forgot-password', async ({ page }) => {
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page).toHaveURL(`${TENANT}/forgot-password`);
  });

  test('the "Sign in centrally" link points at the central origin', async ({ page }) => {
    await expect(page.getByRole('link', { name: 'Sign in centrally' })).toHaveAttribute(
      'href',
      `${CENTRAL}/login`,
    );
  });
});
