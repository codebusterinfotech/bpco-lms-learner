// e2e-real/sign-in.real.spec.ts — password sign-in against the real API.
import { expect, test } from '@playwright/test';
import { fx, origin } from './fixtures';

test.describe('Password sign-in', () => {
  test('a learner signs in and lands on their home page', async ({ page }) => {
    await page.goto(`${origin()}/login`);
    await page.getByLabel('Email address').fill(fx.users.plain.email);
    await page.locator('#password').fill(fx.users.plain.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page).toHaveURL(`${origin()}/`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/plain/i);
  });

  test('a wrong password shows a generic message and stays on the login page', async ({ page }) => {
    await page.goto(`${origin()}/login`);
    await page.getByLabel('Email address').fill(fx.users.plain.email);
    await page.locator('#password').fill('Wrong@12345');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page.getByRole('alert')).toContainText('Invalid email or password.');
    await expect(page).toHaveURL(/\/login$/);
  });
});
