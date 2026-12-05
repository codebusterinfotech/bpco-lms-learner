// e2e-real/certificates-menu-op175.real.spec.ts
//
// OP175 (batch 6): the "Certificates" menu item (desktop sidebar, phone bottom bar) follows the
// course's own switch, Settings > "Issue a certificate on course completion". A learner whose
// only course has it off sees no Certificates item; when the admin turns it on, it appears.
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

test.describe('Certificates menu follows the course switch (OP175)', () => {
  let admin: APIRequestContext;
  const PW = 'Menu@12345';

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };

  /** A new learner whose only course is published with certificates off. */
  async function learnerWithCourse(tag: string): Promise<{ email: string; courseId: string }> {
    const stamp = `${tag}${Date.now()}`;
    const email = `menu.${stamp}@e2eco.test`;
    const user = await ok(await admin.post('/api/v1/users', { data: { email, name: `Menu ${tag}`, roles: ['learner'], password: PW, mustChangePassword: false } }));
    const course = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title: `Menu ${stamp}`, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/modules`, { data: { title: 'M' } }));
    const lesson = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: 'Read', content_type: 'text' } }));
    await ok(await admin.patch(`/api/v1/admin/lessons/${lesson['id']}/text`, { data: { content_html: '<p>Read me.</p>' } }));
    await ok(await admin.patch(`/api/v1/admin/courses/${course['id']}`, {
      data: { issues_certificate: false, cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: course['id'], targets: { user_ids: [user['id']] } } }));
    return { email, courseId: course['id'] };
  }

  /** Opens My Learning and waits for the menu answer, so "no item" is never a timing accident. */
  async function openHome(page: Page): Promise<void> {
    const nav = page.waitForResponse((r) => r.url().includes('/api/v1/learner/nav'));
    await page.goto(`${origin()}/`);
    await nav;
    await expect(page.getByRole('link', { name: /Profile/ }).first()).toBeVisible();
  }

  test.beforeAll(async () => {
    admin = await apiClient();
    await ok(await admin.post('/api/v1/auth/login', { data: { email: fx.users.admin.email, password: fx.users.admin.password } }));
  });

  test.afterAll(async () => {
    await admin.dispose();
  });

  for (const [label, size] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
    test(`CM-01 ${label}: switch off = no Certificates item; switched on = the item shows`, async ({ page }) => {
      await page.setViewportSize(size);
      const { email, courseId } = await learnerWithCourse(label);
      await ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email, password: PW } }));
      await openHome(page);
      await expect(page.getByRole('link', { name: 'Certificates', exact: true })).toHaveCount(0);

      await ok(await admin.patch(`/api/v1/admin/courses/${courseId}`, { data: { issues_certificate: true } }));
      await openHome(page);
      await expect(page.getByRole('link', { name: 'Certificates', exact: true }).first()).toBeVisible();
    });
  }
});
