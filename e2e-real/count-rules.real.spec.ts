// e2e-real/count-rules.real.spec.ts
//
// OP180: a gallery counts the images really opened; after a jump to the last image and a reload,
// the image in between is not ticked and the lesson is not done.
// OP206: a PDF "minimum pages" rule is a count. On page 2 of a "2 of 6 pages" lesson Mark complete
// turns on and the server accepts (it used to need page 3), and a PDF reopens at the page the
// learner left. A real browser, the real API and a real 6-page PDF built in code.
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { apiClient, fx, makePdf, origin, testCategoryId } from './fixtures';

test.describe('Count rules: PDF pages and gallery images (OP206)', () => {
  let admin: APIRequestContext;
  let plainId = '';
  let courseNo = 0;

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };

  /** A published course with one PDF lesson of `pages` pages (and a minimum), assigned to the plain learner. */
  async function pdfLesson(pages: number, minPages: number | null) {
    courseNo += 1;
    const title = `Count ${courseNo} ${Date.now()}`;
    const course = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/modules`, { data: { title: 'M' } }));
    const lesson = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: 'PDF lesson', content_type: 'pdf' } }));
    await ok(await admin.post(`/api/v1/admin/lessons/${lesson['id']}/pdf`, { multipart: { file: { name: 'six.pdf', mimeType: 'application/pdf', buffer: makePdf(pages) } } }));
    if (minPages != null) await ok(await admin.patch(`/api/v1/admin/lessons/${lesson['id']}/pdf`, { data: { min_pages_read: minPages, auto_complete_on_last_page: false } }));
    await ok(await admin.patch(`/api/v1/admin/courses/${course['id']}`, {
      data: { full_description: '<p>About this course.</p>', cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: course['id'], targets: { user_ids: [plainId] } } }));
    return { lessonId: lesson['id'], title };
  }

  /** A real 1 x 1 PNG (the server reads and stores pictures as WebP, so it must be a real picture). */
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

  /** A published course with one gallery lesson of `count` images, assigned to the plain learner. */
  async function galleryLesson(count: number) {
    courseNo += 1;
    const title = `Gallery ${courseNo} ${Date.now()}`;
    const course = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/modules`, { data: { title: 'M' } }));
    const lesson = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: 'Gallery lesson', content_type: 'image_gallery' } }));
    for (let i = 1; i <= count; i++) {
      await ok(await admin.post(`/api/v1/admin/lessons/${lesson['id']}/gallery`, { multipart: { files: { name: `pic${i}.png`, mimeType: 'image/png', buffer: png } } }));
    }
    await ok(await admin.patch(`/api/v1/admin/courses/${course['id']}`, {
      data: { full_description: '<p>About this course.</p>', cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: course['id'], targets: { user_ids: [plainId] } } }));
    return { lessonId: lesson['id'], title };
  }

  /** Signs the browser in as the learner and opens the lesson. */
  async function openLesson(page: Page, lesson: { lessonId: string; title: string }) {
    await ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const mine = await ok<{ data?: { enrolment_id: string; course: { title: string } }[] }>(await page.request.get(`${origin()}/api/v1/learner/my-courses?page_size=50&search=${encodeURIComponent(lesson.title)}`));
    const enrolment = mine.data!.find((e) => e.course.title === lesson.title)!;
    const url = `${origin()}/api/v1/learner/courses/${enrolment.enrolment_id}/lessons/${lesson.lessonId}`;
    await page.goto(`${origin()}/courses/${enrolment.enrolment_id}/lessons/${lesson.lessonId}`);
    return {
      status: async () => (await ok<{ progress: { status: string } }>(await page.request.get(url))).progress.status,
    };
  }
  const markButton = (page: Page) => page.locator('app-mark-complete-button button:visible').first();
  const pagePill = (page: Page) => page.locator('.pdf-pager__pill:visible, .pdf-float--page:visible').first();
  /** One "Next page" press, waiting for the save it makes when it reaches a new page. */
  async function nextPage(page: Page, to: number) {
    const saved = page.waitForResponse((r) => r.url().includes('/position') && r.request().method() === 'PATCH');
    await page.getByRole('button', { name: 'Next page' }).first().click();
    await expect(pagePill(page)).toContainText(`${to} of`);
    await saved;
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

  test('PDF minimum 2 of 6: page 2 turns Mark complete on and the server accepts', async ({ page }) => {
    const lesson = await pdfLesson(6, 2);
    const l = await openLesson(page, lesson);
    await expect(pagePill(page)).toContainText('1 of 6');
    await expect(markButton(page)).toBeDisabled();
    await nextPage(page, 2);
    await expect(markButton(page)).toBeEnabled();
    await page.waitForTimeout(3500); // OP182: the server needs about 3 s for the page after the first
    await markButton(page).click();
    await expect.poll(l.status).toBe('completed');
  });

  test('a PDF reopens at the page the learner left', async ({ page }) => {
    const lesson = await pdfLesson(6, null);
    await openLesson(page, lesson);
    await expect(pagePill(page)).toContainText('1 of 6');
    await nextPage(page, 2);
    await nextPage(page, 3);
    await page.reload();
    await expect(pagePill(page)).toContainText('3 of 6', { timeout: 15_000 });
    await page.waitForTimeout(1500); // the page must stay on 3, not snap back to 1
    await expect(pagePill(page)).toContainText('3 of 6');
    // Only the PDF's own box scrolled: the lesson page itself stays at the top (title in view).
    await expect(page.getByRole('heading', { name: 'PDF lesson' })).toBeInViewport();
  });

  test('gallery: a jump to the last image does not tick the one in between, after a reload too', async ({ page }) => {
    const lesson = await galleryLesson(3);
    const l = await openLesson(page, lesson);
    await expect(page.getByRole('button', { name: 'Image 1, viewed' })).toBeVisible();
    const saved = page.waitForResponse((r) => r.url().includes('/position') && r.request().method() === 'PATCH');
    await page.getByRole('button', { name: 'Image 3', exact: true }).click();
    await saved;
    await page.reload();
    await expect(page.getByRole('button', { name: 'Image 3, viewed' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Image 2', exact: true })).toBeVisible(); // not ticked
    await expect(markButton(page)).toBeDisabled();
    expect(await l.status()).not.toBe('completed');
    // Opening image 2 really: every image seen, Mark complete turns on and the server accepts.
    await page.getByRole('button', { name: 'Image 2', exact: true }).click();
    await expect(markButton(page)).toBeEnabled();
    await page.waitForTimeout(4500); // OP182: the server needs about 2 s for each image after the first
    await markButton(page).click();
    await expect.poll(l.status).toBe('completed');
  });
});
