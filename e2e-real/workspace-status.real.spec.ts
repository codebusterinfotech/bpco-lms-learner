// e2e-real/workspace-status.real.spec.ts — paused / suspended workspace in the learner app (BP-1.7).
// Uses the second workspace (fx.other) so the other suites keep an active one.
import { expect, Page, test } from '@playwright/test';
import { apiClient, fx, origin, setWorkspaceStatus, workspaceId } from './fixtures';

const L = { email: 'ws.learner@e2eother.test', password: 'WsLearn@12345' };
const O = fx.users.otherAdmin;

const signIn = async (page: Page) => {
  await page.goto(`${origin(fx.other)}/login`);
  await page.getByLabel('Email address').fill(L.email);
  await page.locator('#password').fill(L.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
};

test.describe.serial('Workspace status in the learner app', () => {
  let id = '';

  test.beforeAll(async () => {
    id = await workspaceId(fx.other, O.email, O.password);
    const api = await apiClient(fx.other);
    await api.post('/api/v1/auth/login', { data: { email: O.email, password: O.password } });
    await api.post('/api/v1/users', {
      data: { email: L.email, name: 'WS Learner', roles: ['learner'], password: L.password, mustChangePassword: false },
    });
    await api.dispose();
  });

  test.afterAll(async () => setWorkspaceStatus(id, { status: 'active' }));

  test('paused while signed in: the next click shows "This workspace is paused"; sign out works', async ({ page }) => {
    await signIn(page);
    await expect(page).toHaveURL(`${origin(fx.other)}/`);

    await setWorkspaceStatus(id, { status: 'paused', reason: 'payment_due' });
    await page.getByRole('link', { name: /My Courses/ }).first().click();
    await expect(page).toHaveURL(/\/workspace-unavailable\?reason=paused$/);
    await expect(page.getByRole('heading', { name: 'This workspace is paused' })).toBeVisible();
    await expect(page.getByText('Please contact your company admin.')).toBeVisible();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(`${origin(fx.other)}/login`);
  });

  test('paused: sign-in says so and does not get in', async ({ page }) => {
    await signIn(page);
    await expect(page.getByText('This workspace is paused. Please contact your company admin.')).toBeVisible();
    await expect(page).toHaveURL(`${origin(fx.other)}/login`);
  });

  test('suspended: sign-in says so', async ({ page }) => {
    await setWorkspaceStatus(id, { status: 'suspended', reason: 'Test suspension' });
    await signIn(page);
    await expect(page.getByText('This workspace is suspended. Contact ElevityHub support.')).toBeVisible();
  });

  test('reactivated: sign-in works again', async ({ page }) => {
    await setWorkspaceStatus(id, { status: 'active' });
    await signIn(page);
    await expect(page).toHaveURL(`${origin(fx.other)}/`);
  });
});
