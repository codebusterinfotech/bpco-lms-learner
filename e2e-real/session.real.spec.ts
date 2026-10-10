// e2e-real/session.real.spec.ts — renew-and-retry + "Keep me signed in" (BP-1.4, DEC-22, GL-44).
import { expect, Page, test } from '@playwright/test';
import { fx, origin } from './fixtures';

const U = fx.users.plain;

const signIn = async (page: Page, keep = true) => {
  await page.goto(`${origin()}/login`);
  await page.getByLabel('Email address').fill(U.email);
  await page.locator('#password').fill(U.password);
  const box = page.getByLabel('Keep me signed in');
  await expect(box).toBeChecked(); // ticked by default
  if (!keep) await box.uncheck();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(`${origin()}/`);
};

const cookie = async (page: Page, name: string) => (await page.context().cookies()).find((c) => c.name === name);

test('an expired access token is renewed silently; the next click still works', async ({ page }) => {
  await signIn(page);
  // What the browser does after 1 hour: the access cookie is gone, the refresh cookie stays.
  await page.context().clearCookies({ name: 'elevity_auth' });
  expect(await cookie(page, 'elevity_auth')).toBeUndefined();

  await page.getByRole('link', { name: /My Courses/ }).first().click();
  await expect(page).toHaveURL(`${origin()}/courses`);
  await expect.poll(async () => !!(await cookie(page, 'elevity_auth'))).toBe(true);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(`${origin()}/courses`); // not bounced to sign-in
});

test('"Keep me signed in" ticked: cookies with an end date; the access cookie lives about an hour', async ({ page }) => {
  await signIn(page);
  const access = await cookie(page, 'elevity_auth');
  const refresh = await cookie(page, 'elevity_refresh');
  const now = Date.now() / 1000;
  expect(access!.expires - now).toBeGreaterThan(3500);
  expect(access!.expires - now).toBeLessThan(3700);
  expect((refresh!.expires - now) / 86400).toBeGreaterThan(179); // learner: 180 days
});

test('"Keep me signed in" unticked: browser-session cookies', async ({ page }) => {
  await signIn(page, false);
  expect((await cookie(page, 'elevity_auth'))!.expires).toBe(-1);
  expect((await cookie(page, 'elevity_refresh'))!.expires).toBe(-1);
});

test('the Google button follows the box', async ({ page }) => {
  await page.goto(`${origin()}/login`);
  const google = page.getByRole('link', { name: 'Sign in with Google' });
  await expect(google).not.toHaveAttribute('href', /keep=0/);
  await page.getByLabel('Keep me signed in').uncheck();
  await expect(google).toHaveAttribute('href', /[?&]keep=0$/);
});
