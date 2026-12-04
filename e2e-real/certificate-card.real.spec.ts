// e2e-real/certificate-card.real.spec.ts
//
// LF6 (DEC-69): the certificate card on the Course complete page. The seeded workspace
// has no signatory, so a real completion ends with the certificate waiting: the learner
// sees "being prepared" (no reason, no button). A course that gives no certificate shows
// no certificate card at all (answer 1a). Desktop and phone widths.
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

test.describe('Certificate card on Course complete (LF6)', () => {
  let admin: APIRequestContext;
  let plainId = '';
  let courseNo = 0;

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };

  /** A published one-text-lesson course assigned to the plain learner, who completes it. Returns the enrolment id. */
  async function completedCourse(page: Page, extra: Record<string, unknown> = {}): Promise<string> {
    courseNo += 1;
    const title = `Cert card ${courseNo} ${Date.now()}`;
    const course = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/modules`, { data: { title: 'M' } }));
    const lesson = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: 'Read', content_type: 'text' } }));
    await ok(await admin.patch(`/api/v1/admin/lessons/${lesson['id']}/text`, { data: { content_html: '<p>Read me.</p>' } }));
    await ok(await admin.patch(`/api/v1/admin/courses/${course['id']}`, {
      data: { full_description: '<p>About this course.</p>', cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', ...extra },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: course['id'], targets: { user_ids: [plainId] } } }));

    await ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const mine = await ok<{ data?: Array<{ enrolment_id: string; course: { title: string } }> }>(await page.request.get(`${origin()}/api/v1/learner/my-courses?page_size=50&search=${encodeURIComponent(title)}`));
    const enrolmentId = mine.data!.find((e) => e.course.title === title)!.enrolment_id;
    const base = `${origin()}/api/v1/learner/courses/${enrolmentId}/lessons/${lesson['id']}`;
    await ok(await page.request.get(base));
    expect((await page.request.patch(`${base}/position`, { data: { scrolled_to_bottom: true } })).status()).toBe(200); // OP200: every save answers 200 with a body
    await page.waitForTimeout(5500); // OP182: the server needs real time to read even a short article (at least 5 s)
    await ok(await page.request.post(`${base}/complete`, { data: {} }));
    return enrolmentId;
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

  for (const [label, size] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
    test(`L3 ${label}: no signatory, the certificate is "being prepared", with no reason and no button`, async ({ page }) => {
      await page.setViewportSize(size);
      const id = await completedCourse(page);
      await page.goto(`${origin()}/courses/${id}/complete`);
      const card = page.getByTestId('cert-preparing');
      await expect(card).toBeVisible();
      await expect(card).toContainText('Your certificate is being prepared');
      await expect(card).toContainText("We'll notify you as soon as it's ready.");
      await expect(card.getByRole('button')).toHaveCount(0);
      await expect(page.getByText(/signatory/i)).toHaveCount(0);
      await expect(page.getByText('Certificate on the way')).toHaveCount(0);
      await expect(page.getByText('Your certificate is ready')).toHaveCount(0);
    });

    test(`L6 ${label}: a course that gives no certificate shows no certificate card`, async ({ page }) => {
      await page.setViewportSize(size);
      const id = await completedCourse(page, { issues_certificate: false });
      await page.goto(`${origin()}/courses/${id}/complete`);
      await expect(page.getByText('Course complete').or(page.getByText('Course completed')).first()).toBeVisible();
      await expect(page.getByTestId('cert-preparing')).toHaveCount(0);
      await expect(page.getByText('Certificate on the way')).toHaveCount(0);
      await expect(page.getByText('Your certificate is ready')).toHaveCount(0);
    });
  }
});
