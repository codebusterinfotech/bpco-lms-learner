// e2e-real/course-category-op191.real.spec.ts
//
// OP191 (batch 8, user 2026-12-06 a): the course page shows the course's category above the title
// (desktop eyebrow, phone hero line), the same name as the library cards. A course with no
// category sends null (API test CC-02); a new course always has one (LF82), so only the shown case
// is checked here.
import { APIRequestContext, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

test.describe('Category on the course page (OP191)', () => {
  let admin: APIRequestContext;
  let enrolmentId = '';
  let categoryName = '';

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };

  test.beforeAll(async () => {
    admin = await apiClient();
    await ok(await admin.post('/api/v1/auth/login', { data: { email: fx.users.admin.email, password: fx.users.admin.password } }));
    const learner = await apiClient();
    await ok(await learner.post('/api/v1/auth/login', { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const me = await ok<{ id?: string; user?: { id: string } }>(await learner.get('/api/v1/me'));
    const plainId = (me.user?.id ?? me.id)!;

    const categoryId = await testCategoryId(admin);
    const cats = await ok<{ items: { id: string; name: string }[] }>(await admin.get('/api/v1/admin/categories'));
    categoryName = cats.items.find((c) => c.id === categoryId)!.name;

    const title = `OP191 ${Date.now()}`;
    const c = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: categoryId, title, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/modules`, { data: { title: 'M' } }));
    const les = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: 'Read me', content_type: 'text' } }));
    await ok(await admin.patch(`/api/v1/admin/lessons/${les['id']}/text`, { data: { content_html: '<p>Body.</p>' } }));
    await ok(await admin.patch(`/api/v1/admin/courses/${c['id']}`, {
      data: { full_description: '<p>About this course.</p>', cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: c['id'], targets: { user_ids: [plainId] } } }));
    const mine = await ok<{ data?: { enrolment_id: string; course: { title: string } }[] }>(await learner.get(`/api/v1/learner/my-courses?page_size=50&search=${encodeURIComponent(title)}`));
    enrolmentId = mine.data!.find((e) => e.course.title === title)!.enrolment_id;
    await learner.dispose();
  });

  test.afterAll(async () => {
    await admin.dispose();
  });

  test('CG-01 the category shows above the title (desktop eyebrow, phone hero)', async ({ page }) => {
    await ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${origin()}/courses/${enrolmentId}`);
    await expect(page.locator('.cs-desktop .eyebrow')).toHaveText(categoryName);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.cs-mobile .m-cat')).toHaveText(categoryName);
    await expect(page.locator('.cs-mobile .m-cat')).toBeVisible();
  });
});
