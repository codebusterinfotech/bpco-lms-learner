// e2e-real/optional-tag-op201.real.spec.ts
//
// OP201 (DEC-218 Q10 item 1; wording agreed 2026-12-06): an optional lesson carries a small grey
// "Optional" tag in the lesson list (desktop pane, phone curriculum) and on its lesson page; the
// lesson list's module count says "required" when the module has optional lessons ("0 / 2 required"),
// and stays a bare count when it has none. Desktop and phone.
import { Page, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
  if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
  return res.json();
};

// OP228 follow-up: each device builds its own course, so nothing a desktop test does (OT-02 opens
// "Summary", which moves "Resume lesson" and changes which module the phone page opens) can change
// what a phone test sees.
async function makeCourse(device: string): Promise<{ enrolmentId: string; ids: Record<string, string> }> {
  const admin = await apiClient();
  const learner = await apiClient();
  try {
    await ok(await admin.post('/api/v1/auth/login', { data: { email: fx.users.admin.email, password: fx.users.admin.password } }));
    await ok(await learner.post('/api/v1/auth/login', { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
    const me = await ok<{ id?: string; user?: { id: string } }>(await learner.get('/api/v1/me'));
    const plainId = (me.user?.id ?? me.id)!;

    const ids: Record<string, string> = {};
    const title = `OP201 ${device} ${Date.now()}`;
    const c = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    const modules = [
      { title: 'Basics', lessons: [{ key: 'welcome', title: 'Welcome' }, { key: 'extra', title: 'Extra reading', optional: true }, { key: 'rules', title: 'Key rules' }] },
      { title: 'Practice', lessons: [{ key: 'case1', title: 'Case one' }, { key: 'case2', title: 'Case two' }] },
      // OP228: OT-02 opens this required lesson. A short text lesson completes itself once its end
      // is on screen, so OT-02 must not open a lesson in the modules OT-03 counts.
      { title: 'Wrap-up', lessons: [{ key: 'summary', title: 'Summary' }] },
    ];
    for (const m of modules) {
      const mod = await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/modules`, { data: { title: m.title } }));
      for (const l of m.lessons) {
        const les = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: l.title, content_type: 'text' } }));
        await ok(await admin.patch(`/api/v1/admin/lessons/${les['id']}/text`, { data: { content_html: `<p>${l.title} text.</p>` } }));
        if ('optional' in l) await ok(await admin.patch(`/api/v1/admin/lessons/${les['id']}`, { data: { is_required: false } }));
        ids[l.key] = les['id'];
      }
    }
    await ok(await admin.patch(`/api/v1/admin/courses/${c['id']}`, {
      data: { full_description: '<p>About this course.</p>', cover_image_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' },
    }));
    await ok(await admin.post(`/api/v1/admin/courses/${c['id']}/publish`));
    await ok(await admin.post('/api/v1/admin/enrolments', { data: { course_id: c['id'], targets: { user_ids: [plainId] } } }));
    const mine = await ok<{ data?: { enrolment_id: string; course: { title: string } }[] }>(await learner.get(`/api/v1/learner/my-courses?page_size=50&search=${encodeURIComponent(title)}`));
    return { enrolmentId: mine.data!.find((e) => e.course.title === title)!.enrolment_id, ids };
  } finally {
    await learner.dispose();
    await admin.dispose();
  }
}

test.describe('Optional lessons are marked (OP201)', () => {
  const signIn = async (page: Page) =>
    ok(await page.request.post(`${origin()}/api/v1/auth/login`, { data: { email: fx.users.plain.email, password: fx.users.plain.password } }));
  const row = (page: Page, title: string) => page.locator('.lrow:visible', { hasText: title });

  for (const [device, width] of [['desktop', 1280], ['phone', 390]] as const) {
    test.describe(device, () => {
      let enrolmentId = '';
      let ids: Record<string, string> = {};

      test.beforeAll(async () => {
        ({ enrolmentId, ids } = await makeCourse(device));
      });

      test(`OT-01 the lesson list tags only the optional lesson (${device})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await signIn(page);
        await page.goto(`${origin()}/courses/${enrolmentId}`);
        await expect(row(page, 'Extra reading').locator('.opt-tag')).toHaveText('Optional');
        await expect(row(page, 'Welcome').locator('.opt-tag')).toHaveCount(0);
        await expect(row(page, 'Key rules').locator('.opt-tag')).toHaveCount(0);
      });

      test(`OT-02 an optional lesson's page shows the tag; a required lesson's page does not (${device})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await signIn(page);
        await page.goto(`${origin()}/courses/${enrolmentId}/lessons/${ids['extra']}`);
        await expect(page.locator('[data-testid="lesson-optional-tag"]:visible')).toHaveText('Optional');
        await page.goto(`${origin()}/courses/${enrolmentId}/lessons/${ids['summary']}`);
        await expect(page.getByText('Summary text.')).toBeVisible();
        await expect(page.locator('[data-testid="lesson-optional-tag"]:visible')).toHaveCount(0);
      });

      test(`OT-03 the module count says "required" only when the module has optional lessons (${device})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await signIn(page);
        await page.goto(`${origin()}/courses/${enrolmentId}`);
        await expect(page.locator('.mod-head:visible', { hasText: 'Basics' }).locator('.mod-count')).toHaveText('0 / 2 required');
        await expect(page.locator('.mod-head:visible', { hasText: 'Practice' }).locator('.mod-count')).toHaveText('0 / 2');
      });
    });
  }
});
