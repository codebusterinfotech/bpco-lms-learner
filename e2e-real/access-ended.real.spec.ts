// e2e-real/access-ended.real.spec.ts
//
// SEC69 (batch 33): after an admin cancels a learner's enrolment, the course's "After access ends"
// setting decides what still opens. A lesson that stays closed shows "Access ended" with the reason
// and a way back to My Courses (never the drip "not yet available" text), the outline says
// "Access ended", and the course banner's sentence follows the setting. Desktop and phone.
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

test.describe('Access ended (SEC69)', () => {
  let admin: APIRequestContext;
  let plainId = '';
  let courseNo = 0;

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };

  /** A published one-lesson course with this "After access ends" setting, assigned to the plain learner and then cancelled. */
  async function cancelledCourse(page: Page, closedAccess: 'completed_only' | 'none') {
    courseNo += 1;
    const title = `Ended ${courseNo} ${Date.now()}`;
    const course = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/modules`, { data: { title: 'M' } }));
    const lesson = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: 'Read me', content_type: 'text' } }));
    await ok(await admin.patch(`/api/v1/admin/lessons/${lesson['id']}/text`, { data: { content_html: '<p>Secret body.</p>' } }));
    await ok(await admin.patch(`/api/v1/admin/courses/${course['id']}`, {
      data: { closed_access: closedAccess, full_description: '<p>About this course.</p>', cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: course['id'], targets: { user_ids: [plainId] } } }));

    await ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const mine = await ok<{ data?: { enrolment_id: string; course: { title: string } }[] }>(await page.request.get(`${origin()}/api/v1/learner/my-courses?page_size=50&search=${encodeURIComponent(title)}`));
    const enrolmentId = mine.data!.find((e) => e.course.title === title)!.enrolment_id;
    await ok(await admin.post(`/api/v1/admin/enrolments/${enrolmentId}/cancel`, { data: { reason: 'SEC69 check' } }));
    return { enrolmentId, lessonId: lesson['id'] };
  }

  test.beforeAll(async () => {
    admin = await apiClient();
    await ok(await admin.post('/api/v1/auth/login', { data: { email: fx.users.admin.email, password: fx.users.admin.password } }));
    const plain = await apiClient();
    await ok(await plain.post('/api/v1/auth/login', { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const me = await ok<{ id?: string; user?: { id: string } }>(await plain.get('/api/v1/me'));
    plainId = (me.user?.id ?? me.id)!;
    await plain.dispose();
  });

  test.afterAll(async () => {
    await admin.dispose();
  });

  for (const [device, width] of [['desktop', 1280], ['phone', 390]] as const) {
    test(`AE-01 default: a lesson not completed shows Access ended, the reason and My Courses (${device})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const { enrolmentId, lessonId } = await cancelledCourse(page, 'completed_only');
      await page.goto(`${origin()}/courses/${enrolmentId}/lessons/${lessonId}`);
      await expect(page.getByRole('heading', { name: 'Access ended' })).toBeVisible();
      await expect(page.getByText('Only lessons you completed can still be opened.')).toBeVisible();
      await expect(page.getByText('This lesson is not yet available.')).toHaveCount(0);
      await expect(page.getByText('Secret body.')).toHaveCount(0);
      await page.getByRole('link', { name: 'My Courses ›' }).click();
      await expect(page).toHaveURL(/\/courses$/);
    });
  }

  test('AE-02 "No lessons": the banner and the lesson say the lessons can no longer be opened; the outline says Access ended', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 844 });
    const { enrolmentId, lessonId } = await cancelledCourse(page, 'none');
    await page.goto(`${origin()}/courses/${enrolmentId}`);
    // OP208: the phone layout carries the same banner (hidden on desktop), so look in the desktop layout.
    await expect(page.locator('.cs-desktop').getByText('Your access to this course has been cancelled. Its lessons can no longer be opened.')).toBeVisible();
    await expect(page.getByText('Access ended', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Unlocks after Module/)).toHaveCount(0);
    await page.goto(`${origin()}/courses/${enrolmentId}/lessons/${lessonId}`);
    await expect(page.getByText("This course's lessons can no longer be opened.")).toBeVisible();
  });
});
