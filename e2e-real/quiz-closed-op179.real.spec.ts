// e2e-real/quiz-closed-op179.real.spec.ts: OP179 (user 2026-12-03 a). When the lesson locks or the course
// ends while a quiz is open, Submit says so and leaves the quiz, with the same messages as starting a quiz:
// "This lesson is locked." (back to the lesson, which shows its lock page) or "This course is no longer
// active. Contact your admin." (back to My Courses). Before, it said "We couldn't submit your quiz. Your
// answers are saved. Please try again.", which could never work.
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

const RETRY = "We couldn't submit your quiz. Your answers are saved. Please try again.";

test.describe('Quiz submit when the lesson locked or the course ended (OP179)', () => {
  let admin: APIRequestContext;
  let plainId = '';

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };

  /** A published course with two one-question quizzes, assigned to the plain learner. */
  async function quizCourse() {
    const title = `OP179 ${Date.now()}`;
    const course = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/modules`, { data: { title: 'M' } }));
    const lessons: string[] = [];
    for (const t of ['First quiz', 'Second quiz']) {
      const lesson = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: t, content_type: 'quiz' } }));
      lessons.push(lesson['id']);
      const quiz = await ok<{ id: string }>(await admin.get(`/api/v1/admin/lessons/${lesson['id']}/quiz`));
      await ok(await admin.post(`/api/v1/admin/quizzes/${quiz.id}/questions`, {
        data: { question_type: 'single_choice', question_text: 'Pick A', options: [{ option_text: 'A', is_correct: true }, { option_text: 'B' }] },
      }));
    }
    await ok(await admin.patch(`/api/v1/admin/courses/${course['id']}`, {
      data: { cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/publish`));
    const assigned = await ok<{ created_enrolment_ids: string[] }>(await admin.post('/api/v1/admin/enrolments', { data: { course_id: course['id'], targets: { user_ids: [plainId] }, notify_in_app: false } }));
    return { courseId: course['id'], lessons, enrolmentId: assigned.created_enrolment_ids[0] };
  }

  /** Signs the browser in as the learner, opens the quiz and picks the answer, ready to submit. */
  async function openQuizAndAnswer(page: Page, enrolmentId: string, lessonId: string) {
    await ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    await page.goto(`${origin()}/courses/${enrolmentId}/lessons/${lessonId}/quiz`);
    await page.locator('.opt', { hasText: 'A' }).first().click();
  }
  async function submit(page: Page) {
    await page.locator('.q-foot-next:visible, .qm-primary:visible').first().click();
    await page.locator('.confirm-ok').click();
  }
  const toast = (page: Page) => page.locator('.p-toast-message');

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

  test('OP179-L1 the lesson locks while the quiz is open: Submit says it is locked and opens the lesson', async ({ page }) => {
    const c = await quizCourse();
    await openQuizAndAnswer(page, c.enrolmentId, c.lessons[1]);
    // The admin switches to Sequential by lesson; "First quiz" is not done, so "Second quiz" locks.
    await ok(await admin.patch(`/api/v1/admin/courses/${c.courseId}`, { data: { drip_mode: 'sequential_lesson' } }));

    await submit(page);
    await expect(toast(page)).toContainText('This lesson is locked.');
    await expect(toast(page)).not.toContainText(RETRY);
    await expect(page).toHaveURL(new RegExp(`/courses/${c.enrolmentId}/lessons/${c.lessons[1]}$`));
  });

  test('OP179-L2 the course ended while the quiz is open: Submit says so and opens My Courses', async ({ page }) => {
    const c = await quizCourse();
    await openQuizAndAnswer(page, c.enrolmentId, c.lessons[0]);
    // The API refusal itself is tested in the API (course-change-progress OP179-E4); here the screen's answer to it.
    await page.route((url) => url.pathname.endsWith('/submit'), (route) =>
      route.fulfill({ status: 403, json: { statusCode: 403, code: 'enrolment_not_active', message: 'This enrolment is not active.' } }));

    await submit(page);
    await expect(toast(page)).toContainText('This course is no longer active. Contact your admin.');
    await expect(toast(page)).not.toContainText(RETRY);
    await expect(page).toHaveURL(new RegExp('/courses$'));
  });
});
