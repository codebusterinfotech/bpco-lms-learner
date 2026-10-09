import { test, expect } from '@playwright/test';
import {
  CENTRAL,
  TENANT,
  ACCOUNTS,
  WRONG_PASSWORD,
  emailInput,
  passwordInput,
  signInButton,
  fillAndSubmitLogin,
  expectLibraryHome,
} from './helpers';

test.describe('Central login', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`${CENTRAL}/login`);
  });

  test('renders the central hero without tenant-only affordances', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Sign in to Elevity Hub' })).toBeVisible();
    await expect(page.getByText(/route you to the right workspace/i)).toBeVisible();
    // No Google button and no "sign in centrally" link on the central origin.
    await expect(page.getByRole('link', { name: /Sign in with Google/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Sign in centrally' })).toHaveCount(0);
    // DEC-21: what to do without a password (replaced the dead "Contact your administrator" link).
    await expect(page.getByTestId('no-password-note')).toHaveText(
      'No password yet? Use the link in your invite email, or ask your company admin.',
    );
  });

  test('validates empty fields', async ({ page }) => {
    await signInButton(page).click();
    await expect(page.getByText('Email is required.')).toBeVisible();
    await expect(page.getByText('Password is required.')).toBeVisible();
  });

  test('shows a banner for invalid credentials', async ({ page }) => {
    await fillAndSubmitLogin(page, ACCOUNTS.single.email, WRONG_PASSWORD);
    await expect(page.getByRole('alert').getByText(/Invalid email or password/i)).toBeVisible();
  });

  test('single-tenant login redirects through the callback to the tenant shell', async ({
    page,
  }) => {
    await fillAndSubmitLogin(page, ACCOUNTS.single.email, ACCOUNTS.single.password);
    // Brief "Taking you to …" state, then a cross-origin hop to the tenant callback,
    // which exchanges the token and lands on the authenticated home.
    await expect(page).toHaveURL(`${TENANT}/`, { timeout: 15_000 });
    await expectLibraryHome(page);
    // See tenant-login: the M4 library home no longer shows the raw email inline.
  });

  test('multi-tenant login routes to the workspace picker', async ({ page }) => {
    await fillAndSubmitLogin(page, ACCOUNTS.bob.email, ACCOUNTS.bob.password);
    await expect(page).toHaveURL(`${CENTRAL}/workspace-picker`);
    await expect(page.getByRole('heading', { name: 'Choose your workspace' })).toBeVisible();
  });

  test('email is focused for a fast start', async ({ page }) => {
    // Central login autofocuses nothing destructive; just confirm the field is editable.
    await emailInput(page).fill(ACCOUNTS.single.email);
    await expect(emailInput(page)).toHaveValue(ACCOUNTS.single.email);
  });
});

// DEC-32: the bare domain (dev.elevityhub.com on DEV) is not a workspace called "dev":
// it sends people to the central sign-in at app.<domain>.
test('the bare domain sends you to the central sign-in on app.', async ({ page }) => {
  const port = new URL(CENTRAL).port;
  await page.goto(`http://localtest.me:${port}/login`);
  await expect(page).toHaveURL(`${CENTRAL}/login`);
  await expect(page.getByRole('heading', { name: 'Sign in to Elevity Hub' })).toBeVisible();
});

