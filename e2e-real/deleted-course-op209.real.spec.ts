// e2e-real/deleted-course-op209.real.spec.ts
//
// OP209 (batch 8; wording agreed 2026-12-06): a link to a deleted course (course page, or a lesson
// of it) says "This course is no longer available" with "Back to My Courses" and no "Try again";
// a link to a deleted lesson of a live course says "This lesson is no longer available." with
// "Back to course". Any other load error still offers Try again.
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

const COURSE_GONE = 'This course is no longer available';
const LESSON_GONE = 'This lesson is no longer available.';

test.describe('Deleted course and lesson links (OP209)', () => {
  let admin: APIRequestContext;
  let plainId = '';
  let courseNo = 0;

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.status() === 204 ? ({} as T) : res.json();
  };

  /** A published course with two lessons, assigned to the plain learner. */
  async function enrolled() {
    courseNo += 1;
    const title = `OP209 ${courseNo} ${Date.now()}`;
    const c = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/modules`, { data: { title: 'M' } }));
    const lessons: string[] = [];
    for (const name of ['First', 'Second']) {
      const les = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: name, content_type: 'text' } }));
      await ok(await admin.patch(`/api/v1/admin/lessons/${les['id']}/text`, { data: { content_html: `<p>${name} body.</p>` } }));
      lessons.push(les['id']);
    }
    await ok(await admin.patch(`/api/v1/admin/courses/${c['id']}`, {
      data: { full_description: '<p>About this course.</p>', cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: c['id'], targets: { user_ids: [plainId] } } }));
    const learner = await apiClient();
    await ok(await learner.post('/api/v1/auth/login', { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const mine = await ok<{ data?: { enrolment_id: string; course: { title: string } }[] }>(await learner.get(`/api/v1/learner/my-courses?page_size=50&search=${encodeURIComponent(title)}`));
    await learner.dispose();
    return { courseId: c['id'], enrolmentId: mine.data!.find((e) => e.course.title === title)!.enrolment_id, lessons };
  }

  /** The same course, then archived and deleted by the admin (as the admin's delete box does). */
  async function deletedCourse() {
    const e = await enrolled();
    await ok(await admin.post(`/api/v1/admin/courses/${e.courseId}/archive`, { data: { reason: 'OP209 check' } }));
    await ok(await admin.delete(`/api/v1/admin/courses/${e.courseId}?confirm=delete&force=true`));
    return e;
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

  const signIn = async (page: Page, width: number) => {
    await page.setViewportSize({ width, height: 844 });
    await ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
  };

  for (const [device, width] of [['desktop', 1280], ['phone', 390]] as const) {
    test(`DC-01 a deleted course's link: "no longer available", Back to My Courses, no Try again (${device})`, async ({ page }) => {
      const { enrolmentId } = await deletedCourse();
      await signIn(page, width);
      await page.goto(`${origin()}/courses/${enrolmentId}`);
      await expect(page.getByText(COURSE_GONE)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
      await page.getByRole('link', { name: 'Back to My Courses' }).click();
      await expect(page).toHaveURL(/\/courses$/);
    });
  }

  test('DC-02 a network failure on a live course still offers Try again', async ({ page }) => {
    const { enrolmentId } = await enrolled();
    await signIn(page, 1280);
    await page.route(`**/api/v1/learner/courses/${enrolmentId}`, (route) => route.abort('failed'));
    await page.goto(`${origin()}/courses/${enrolmentId}`);
    await expect(page.getByText("We couldn't load this course.")).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(page.getByText(COURSE_GONE)).toHaveCount(0);
  });

  test('DC-03 a lesson link of a deleted course says the course is no longer available', async ({ page }) => {
    const { enrolmentId, lessons } = await deletedCourse();
    await signIn(page, 1280);
    await page.goto(`${origin()}/courses/${enrolmentId}/lessons/${lessons[0]}`);
    await expect(page.getByText(COURSE_GONE)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to My Courses' })).toBeVisible();
    await expect(page.getByText("We couldn't load this lesson.")).toHaveCount(0);
  });

  test('DC-04 a deleted lesson of a live course: "This lesson is no longer available." with Back to course', async ({ page }) => {
    const { enrolmentId, lessons } = await enrolled();
    await ok(await admin.delete(`/api/v1/admin/lessons/${lessons[1]}`));
    await signIn(page, 390);
    await page.goto(`${origin()}/courses/${enrolmentId}/lessons/${lessons[1]}`);
    await expect(page.getByText(LESSON_GONE)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Back to course' }).click();
    await expect(page).toHaveURL(new RegExp(`/courses/${enrolmentId}$`));
  });
});
