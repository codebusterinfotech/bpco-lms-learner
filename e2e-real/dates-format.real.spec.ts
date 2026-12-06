// e2e-real/dates-format.real.spec.ts: LF44 (user 2026-11-08). Learner dates do not follow the browser's
// own format: in a US-English browser a lesson opening on 5 Oct must not read "Unlocks 10/5/2027"
// (10 May in India), and the My courses due date must not be "Nov 7, 2026".
import { APIRequestContext, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

test.use({ locale: 'en-US', timezoneId: 'Asia/Kolkata' });

const UNLOCK = '2027-10-05'; // OP227: a fixed unlock day (OP174), opens at 12:00 AM in the workspace time zone

test('LF44 unlock and due dates read "5 Oct 2027" style in a US-English browser', async ({ page }) => {
  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };
  const admin: APIRequestContext = await apiClient();
  await ok(await admin.post('/api/v1/auth/login', { data: { email: fx.users.admin.email, password: fx.users.admin.password } }));
  // OP230: a learner of its own, whose only course is this one, so Home always shows it as
  // "Your next step" whatever courses other specs leave with the seeded learner.
  const learnerEmail = `lf44.${Date.now()}@e2eco.test`;
  const learnerPassword = 'Learner@12345';
  const created = await ok(await admin.post('/api/v1/users', {
    data: { email: learnerEmail, name: 'LF44 Learner', roles: ['learner'], password: learnerPassword, mustChangePassword: false },
  }));
  const learnerId = created['id'];
  const learner = await apiClient();
  await ok(await learner.post('/api/v1/auth/login', { data: { email: learnerEmail, password: learnerPassword } }));

  // Scheduled + sequential: lesson 2 needs lesson 1 done AND 5 Oct 2027 ("prev_lesson_and_date", the reason
  // the learner app shows a date for; date-only lessons show none, see LF53). Due 30 days after enrolment.
  const title = `LF44 dates ${Date.now()}`;
  const course = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
  const mod = await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/modules`, { data: { title: 'M' } }));
  const lessons: string[] = [];
  for (const [name, at] of [['Open lesson', '2026-01-01'], ['Later lesson', UNLOCK]]) {
    const l = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: name, content_type: 'text' } }));
    await ok(await admin.patch(`/api/v1/admin/lessons/${l['id']}/text`, { data: { content_html: '<p>Text.</p>' } }));
    await ok(await admin.patch(`/api/v1/admin/lessons/${l['id']}`, { data: { unlock_date: at } }));
    lessons.push(l['id']);
  }
  await ok(await admin.patch(`/api/v1/admin/courses/${course['id']}`, {
    data: {
      full_description: '<p>About.</p>',
      cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==',
      drip_mode: 'scheduled_and_sequential',
      schedule_granularity: 'lesson',
      schedule_date_mode: 'absolute',
      default_due_date_offset_days: 30,
    },
  }));
  await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/publish`));
  await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: course['id'], targets: { user_ids: [learnerId] }, due_date_mode: 'course_default' } }));

  const mine = await ok<{ data?: Array<{ enrolment_id: string; due_date: string | null; course: { title: string } }> }>(
    await learner.get(`/api/v1/learner/my-courses?page_size=50&search=${encodeURIComponent(title)}`), // OP216: by title, not the first 50
  );
  const enrolment = mine.data!.find((e) => e.course.title === title)!;
  expect(enrolment.due_date).toBeTruthy();
  const due = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
    .format(new Date(enrolment.due_date!));
  await learner.dispose();
  await admin.dispose();

  await ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: learnerEmail, password: learnerPassword } }));

  // Course outline.
  await page.goto(`${origin()}/courses/${enrolment.enrolment_id}`);
  await expect(page.getByText('Unlocks 5 Oct 2027').first()).toBeVisible();

  // The locked lesson.
  await page.goto(`${origin()}/courses/${enrolment.enrolment_id}/lessons/${lessons[1]}`);
  await expect(page.getByText("Unlocks on 5 Oct 2027 once you've completed the previous lesson.").first()).toBeVisible();

  // Home (My Learning): the due date on hover, shown on started courses; opening lesson 1 starts it.
  await page.goto(`${origin()}/courses/${enrolment.enrolment_id}/lessons/${lessons[0]}`);
  await expect(page.getByText('Text.').first()).toBeVisible();
  await page.goto(`${origin()}/`);
  // LF49 Home: the course is either the "Your next step" card ("Due 22 Dec") or a Continue learning
  // row (hover "Due 22 Dec 2026"); never both. Either way the date is in the fixed day-month style.
  const dueShort = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
    .format(new Date(enrolment.due_date!));
  await expect(
    page.locator(`[title="Due ${due}"]`).or(page.locator('.next-meta', { hasText: `Due ${dueShort}` })).first(),
  ).toBeAttached();
});
