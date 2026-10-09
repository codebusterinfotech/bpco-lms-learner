// e2e-real/two-factor.real.spec.ts — 2FA sign-in flows against the real API (DEC-24, GL-5).
import { expect, Page, test } from '@playwright/test';
import { challengeFor, enrolTwoFactor, fx, origin } from './fixtures';

const U = fx.users.twofa;

test.describe.serial('Two-factor sign-in', () => {
  let codes: string[] = [];

  test.beforeAll(async () => {
    ({ recoveryCodes: codes } = await enrolTwoFactor(U.email, U.password));
  });

  const passwordStep = async (page: Page) => {
    await page.goto(`${origin()}/login`);
    await page.getByLabel('Email address').fill(U.email);
    await page.locator('#password').fill(U.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  };

  test('after the password, the code step appears instead of crashing (GL-5)', async ({ page }) => {
    await passwordStep(page);
    await expect(page.getByRole('heading', { name: 'Two-factor authentication' })).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('a wrong code shows a message and keeps the code step', async ({ page }) => {
    await passwordStep(page);
    await page.locator('#tfa-code').fill('000000');
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page.getByRole('alert')).toContainText('That code is not valid');
    await expect(page.locator('#tfa-code')).toBeVisible();
  });

  test('a backup code signs in', async ({ page }) => {
    await passwordStep(page);
    await page.locator('#tfa-code').fill(codes[0]);
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page).toHaveURL(`${origin()}/`);
  });

  test('"trust this device" skips the code next time', async ({ page, context }) => {
    await passwordStep(page);
    await page.locator('#tfa-code').fill(codes[1]);
    await page.getByLabel('Trust this device for 30 days').check();
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page).toHaveURL(`${origin()}/`);

    // Sign out locally: drop the session cookies, keep the trust cookie.
    const trust = (await context.cookies()).filter((c) => c.name === 'elevity_td');
    expect(trust).toHaveLength(1);
    await context.clearCookies();
    await context.addCookies(trust);

    await passwordStep(page);
    await expect(page).toHaveURL(`${origin()}/`);
  });

  test('the Google return link (?twofa=) opens the code step', async ({ page }) => {
    const challenge = await challengeFor(U.email, U.password);
    await page.goto(`${origin()}/login?twofa=${challenge}`);
    await expect(page.getByRole('heading', { name: 'Two-factor authentication' })).toBeVisible();
    await page.locator('#tfa-code').fill(codes[2]);
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page).toHaveURL(`${origin()}/`);
  });

  test('"Lost your phone?" leads to the self-serve reset', async ({ page }) => {
    await passwordStep(page);
    await page.getByRole('link', { name: 'Lost your phone and backup codes?' }).click();
    await expect(page.getByRole('heading', { name: 'Lost your phone?' })).toBeVisible();
    await page.getByLabel('Email address').fill(U.email);
    await page.getByLabel('Password').fill(U.password);
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  });

  test('an invalid cancel link explains that it cannot be used', async ({ page }) => {
    await page.goto(`${origin()}/2fa-reset/cancel?token=not-a-real-token-123`);
    await expect(page.getByRole('heading', { name: "This link can't be used" })).toBeVisible();
  });
});
