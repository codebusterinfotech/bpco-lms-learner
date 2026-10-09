// e2e-real/choose-password.real.spec.ts — admin-set password → "choose your own" (BP-1.3, DEC-21).
import { expect, Page, test } from '@playwright/test';
import { apiClient, fx, origin } from './fixtures';

const PERSON = { email: 'temp.pass@e2eco.test', temp: 'Temp@12345', own: 'Mine@12345' };

const signIn = async (page: Page, email: string, password: string) => {
  await page.goto(`${origin()}/login`);
  await page.getByLabel('Email address').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
};

test('the sign-in page tells people without a password what to do', async ({ page }) => {
  await page.goto(`${origin()}/login`);
  await expect(page.getByTestId('no-password-note')).toHaveText(
    'No password yet? Use the link in your invite email, or ask your company admin.',
  );
});

test.describe.serial('Admin-set password', () => {
  test.beforeAll(async () => {
    // The workspace admin adds the person with a temporary password.
    const api = await apiClient();
    await api.post('/api/v1/auth/login', { data: { email: fx.users.admin.email, password: fx.users.admin.password } });
    const res = await api.post('/api/v1/users', {
      data: { email: PERSON.email, name: 'Temp Pass', roles: ['learner'], password: PERSON.temp },
    });
    if (res.status() !== 201) throw new Error(`create failed: ${res.status()} ${await res.text()}`);
    await api.dispose();
  });

  test('first sign-in goes to "Choose your own password" and nothing else opens', async ({ page }) => {
    await signIn(page, PERSON.email, PERSON.temp);
    await expect(page).toHaveURL(`${origin()}/choose-password`);
    await expect(page.getByRole('heading', { name: 'Choose your own password' })).toBeVisible();

    await page.goto(`${origin()}/courses`);
    await expect(page).toHaveURL(`${origin()}/choose-password`);
  });

  test('wrong temporary password and reusing it are caught; a new one continues home', async ({ page }) => {
    await signIn(page, PERSON.email, PERSON.temp);
    await expect(page).toHaveURL(`${origin()}/choose-password`);
    const save = page.getByRole('button', { name: 'Save and continue' });

    // Same as the temporary one: blocked before sending.
    await page.getByLabel('Temporary password').fill(PERSON.temp);
    await page.getByLabel('New password', { exact: true }).fill(PERSON.temp);
    await page.getByLabel('Confirm new password').fill(PERSON.temp);
    await expect(page.getByText('Choose a password different from the temporary one.')).toBeVisible();
    await expect(save).toBeDisabled();

    // Wrong temporary password.
    await page.getByLabel('Temporary password').fill('Wrong@12345');
    await page.getByLabel('New password', { exact: true }).fill(PERSON.own);
    await page.getByLabel('Confirm new password').fill(PERSON.own);
    await save.click();
    await expect(page.getByText('That is not the temporary password your admin set.')).toBeVisible();
    await expect(page).toHaveURL(`${origin()}/choose-password`);

    // Correct.
    await page.getByLabel('Temporary password').fill(PERSON.temp);
    await save.click();
    await expect(page).toHaveURL(`${origin()}/`);
  });

  test('afterwards the new password signs straight in and the old one is gone', async ({ page }) => {
    await signIn(page, PERSON.email, PERSON.own);
    await expect(page).toHaveURL(`${origin()}/`);
    await page.goto(`${origin()}/choose-password`);
    await expect(page).toHaveURL(`${origin()}/`);

    await page.context().clearCookies();
    await signIn(page, PERSON.email, PERSON.temp);
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(`${origin()}/login`);
  });
});
