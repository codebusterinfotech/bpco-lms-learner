// e2e-real/central-sign-in.real.spec.ts — the common sign-in on app. (BP-2.3, DEC-20, DEC-23):
// one workspace goes straight in, several show the picker, the last one is
// remembered (Q1 a), "Switch workspace" from the profile menu, forgot password.
import { expect, Page, test } from '@playwright/test';
import { fx, origin, setWorkspaceStatus, workspaceId } from './fixtures';

const PORT = Number(process.env['E2E_PORT'] ?? 4201);
const APP = `http://app.localtest.me:${PORT}`;
const M = fx.users.multi;

const centralSignIn = async (page: Page, email: string, password: string) => {
  await page.goto(`${APP}/login`);
  await page.getByLabel('Email address').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
};

test.describe.serial('Common sign-in on app.', () => {
  test('one workspace: straight in, already signed in', async ({ page }) => {
    await centralSignIn(page, fx.users.plain.email, fx.users.plain.password);
    await expect(page).toHaveURL(`${origin()}/`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/plain/i);
  });

  test('several workspaces, none remembered yet: pick one', async ({ page }) => {
    await centralSignIn(page, M.email, M.password);
    await expect(page.getByRole('heading', { name: 'Choose your workspace' })).toBeVisible();
    await expect(page.getByRole('button', { name: /E2E Co/ })).toBeVisible();
    await page.getByRole('button', { name: /E2E Other/ }).click();
    await expect(page).toHaveURL(`${origin(fx.other)}/`);
  });

  test('next time: straight into the last workspace', async ({ page }) => {
    await centralSignIn(page, M.email, M.password);
    await expect(page).toHaveURL(`${origin(fx.other)}/`);
  });

  test('"Switch workspace" in the profile menu opens the other workspace, no password', async ({ page }) => {
    await centralSignIn(page, M.email, M.password);
    await expect(page).toHaveURL(`${origin(fx.other)}/`);
    await page.locator('.user-pill').click();
    await page.getByTestId('menu-switch-workspace').click();
    await expect(page.getByRole('heading', { name: 'Switch workspace' })).toBeVisible();
    await expect(page.getByTestId('switch-list')).toContainText('Current');
    await page.getByRole('button', { name: /E2E Co/ }).click();
    await expect(page).toHaveURL(`${origin()}/`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/multi/i);
  });

  test('a single-workspace person sees no "Switch workspace"', async ({ page }) => {
    await centralSignIn(page, fx.users.plain.email, fx.users.plain.password);
    await expect(page).toHaveURL(`${origin()}/`);
    await page.locator('.user-pill').click();
    await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeVisible();
    await expect(page.getByTestId('menu-switch-workspace')).toHaveCount(0);
  });

  test('a paused workspace is hidden from a learner: goes straight to the open one', async ({ page }) => {
    const otherId = await workspaceId(fx.other, fx.users.otherAdmin.email, fx.users.otherAdmin.password);
    await setWorkspaceStatus(otherId, { status: 'paused', reason: 'payment_due' });
    try {
      await centralSignIn(page, M.email, M.password);
      await expect(page).toHaveURL(`${origin()}/`);
    } finally {
      await setWorkspaceStatus(otherId, { status: 'active' });
    }
  });

  test('forgot password works on app.', async ({ page }) => {
    await page.goto(`${APP}/login`);
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
    await page.getByLabel('Email address').fill(M.email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  });
});

// BP-2.4: Google through one return address on app. (DEC-26).
test.describe('Google sign-in buttons', () => {
  test('on app.: "Continue with Google" starts on app. and follows "Keep me signed in"', async ({ page }) => {
    await page.goto(`${APP}/login`);
    const google = page.getByRole('link', { name: 'Continue with Google' });
    await expect(google).toHaveAttribute('href', '/api/v1/auth/google/initiate');
    await page.getByLabel('Keep me signed in').uncheck();
    await expect(google).toHaveAttribute('href', '/api/v1/auth/google/initiate?keep=0');
  });

  test('on a workspace page: the button goes to app. with where it started', async ({ page }) => {
    await page.goto(`${origin()}/login`);
    const href = await page.getByRole('link', { name: /Sign in with Google/ }).getAttribute('href');
    expect(href).toBe(`${APP}/api/v1/auth/google/initiate?from=${fx.tenant}`);
  });

  test('back on app. with ?error=: the reason is shown', async ({ page }) => {
    await page.goto(`${APP}/login?error=AUTH_GOOGLE_EMAIL_NOT_FOUND`);
    await expect(page.getByTestId('google-error')).toContainText('No ElevityHub account for this Google email');
  });
});
