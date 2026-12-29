// e2e-real/lesson-rules.real.spec.ts
//
// SEC40: the server checks lesson completion, and video and audio against real time.
// A real browser and the real API, so a genuine learner is proved not to be refused:
// the app saves its latest position before Mark Complete, and these tests really wait.
import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { apiClient, fx, origin, testCategoryId } from './fixtures';

test.describe('Lesson completion rules (SEC40)', () => {
  let admin: APIRequestContext;
  let plainId = '';
  let courseNo = 0;

  const ok = async <T = Record<string, string>>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<T> }): Promise<T> => {
    if (!res.ok()) throw new Error(`${res.status()} ${await res.text()}`);
    return res.json();
  };

  /** A published course with one lesson of this type, assigned to the plain learner. */
  async function lessonFor(type: string, addContent: (lessonId: string) => Promise<unknown>) {
    courseNo += 1;
    const title = `Rules ${courseNo} ${Date.now()}`;
    const course = await ok(await admin.post('/api/v1/admin/courses', { data: { category_id: await testCategoryId(admin), title, short_description: 'Short' } }));
    const mod = await ok(await admin.post(`/api/v1/admin/courses/${course['id']}/modules`, { data: { title: 'M' } }));
    const lesson = await ok(await admin.post(`/api/v1/admin/modules/${mod['id']}/lessons`, { data: { title: `${type} lesson`, content_type: type } }));
    await addContent(lesson['id']);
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
    // OP232, OP233: wait for the app's own lesson request. A status call sent before it could complete a
    // "complete on open" lesson ahead of the app (no "Course complete." note), or carry the session the
    // app's start-up refresh is replacing (401 "Your session is no longer valid").
    const appLoaded = page.waitForResponse((r) => r.request().method() === 'GET' && r.url() === url);
    await page.goto(`${origin()}/courses/${enrolment.enrolment_id}/lessons/${lesson.lessonId}`);
    await appLoaded;
    return {
      status: async () => (await ok<{ progress: { status: string } }>(await page.request.get(url))).progress.status,
    };
  }
  const markButton = (page: Page) => page.locator('app-mark-complete-button button:visible').first();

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

  // OP200 (user 2026-12-04): the percent is what the server counts, so a skip shows no progress and
  // Mark complete stays off; it turns on only when the server will accept.
  test('audio: skipping to the end counts nothing and Mark complete stays off, waiting does not help; listening through works', async ({ page }) => {
    // 1,000 MPEG-1 Layer III frames, about 26 seconds, so 85% at 2x needs about 11 seconds.
    const frame = Buffer.alloc(417);
    frame.set([0xff, 0xfb, 0x90, 0x00]);
    const mp3 = Buffer.concat(Array.from({ length: 1000 }, () => frame));
    const lesson = await lessonFor('audio', async (id) =>
      ok(await admin.post(`/api/v1/admin/lessons/${id}/audio`, { multipart: { file: { name: 'talk.mp3', mimeType: 'audio/mpeg', buffer: mp3 } } })),
    );
    // Local uploads are not behind the dev-server proxy (production serves them from Bunny).
    await page.route('**/uploads/**', (route) => route.fulfill({ status: 200, contentType: 'audio/mpeg', body: mp3 }));
    const l = await openLesson(page, lesson);
    await page.waitForFunction(() => (document.querySelector('audio')?.duration ?? 0) > 0);
    // Skip to the end by clicking the end of the waveform.
    const wave = page.getByRole('slider', { name: 'Seek' });
    const box = (await wave.boundingBox())!;
    await wave.click({ position: { x: box.width - 2, y: box.height / 2 } });
    await page.waitForTimeout(1_500);
    await expect(page.getByText('Listened to 0% of this lesson')).toBeVisible();
    await expect(markButton(page)).toBeDisabled();
    expect(await l.status()).not.toBe('completed');

    // SEC64: time with the page open is not listening.
    await page.waitForTimeout(13_000);
    await expect(page.getByText('Listened to 0% of this lesson')).toBeVisible();
    await expect(markButton(page)).toBeDisabled();
    expect(await l.status()).not.toBe('completed');

    // Back to the start, 2x, listen to the end: the same button works.
    await wave.click({ position: { x: 1, y: box.height / 2 } });
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /^Playback speed/ }).click();
    await expect(page.getByRole('button', { name: 'Playback speed 2x' })).toBeVisible();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('audio')?.ended === true, null, { timeout: 30_000 });
    await markButton(page).click();
    await expect.poll(() => l.status()).toBe('completed');
  });

  // OP238 (user 2026-12-06): a save that reaches the server late must not cost listening time; the
  // time it did not use carries forward to the next save (seen in CI: 77% after listening to the end).
  test('audio at 2x: a save that reaches the server 3 s late still counts in full, and Mark complete works (OP238)', async ({ page }) => {
    const frame = Buffer.alloc(417);
    frame.set([0xff, 0xfb, 0x90, 0x00]);
    const mp3 = Buffer.concat(Array.from({ length: 1000 }, () => frame));
    const lesson = await lessonFor('audio', async (id) =>
      ok(await admin.post(`/api/v1/admin/lessons/${id}/audio`, { multipart: { file: { name: 'talk.mp3', mimeType: 'audio/mpeg', buffer: mp3 } } })),
    );
    await page.route('**/uploads/**', (route) => route.fulfill({ status: 200, contentType: 'audio/mpeg', body: mp3 }));
    let listening = false;
    let savesWhileListening = 0;
    await page.route('**/position', async (route) => {
      // The second save made while listening is held back 3 s, as on a patchy connection.
      if (listening && ++savesWhileListening === 2) await new Promise((done) => setTimeout(done, 3_000));
      await route.fallback();
    });
    const l = await openLesson(page, lesson);
    await page.waitForFunction(() => (document.querySelector('audio')?.duration ?? 0) > 0);
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /^Playback speed/ }).click();
    await expect(page.getByRole('button', { name: 'Playback speed 2x' })).toBeVisible();
    listening = true;
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('audio')?.ended === true, null, { timeout: 30_000 });
    expect(savesWhileListening).toBeGreaterThanOrEqual(2);
    await markButton(page).click();
    await expect.poll(() => l.status()).toBe('completed');
  });

  // An MP4 header (the API checks the bytes, SEC52), then padding.
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(2036)]);
  const videoLesson = () =>
    lessonFor('video', async (id) =>
      ok(await admin.post(`/api/v1/admin/lessons/${id}/video`, { multipart: { file: { name: 'clip.mp4', mimeType: 'video/mp4', buffer: mp4 } } })),
    );

  /**
   * SW47: without Bunny an uploaded file plays in the browser's own player (VF-01 to VF-04). These two
   * tests are about a player page in a frame, as with Bunny: the lesson gets the address of a silent one.
   */
  const withPlayerPage = async (page: Page) => {
    await page.route('**/e2e-player*', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>player</p>' }));
    await page.route('**/api/v1/learner/**', async (route) => {
      const res = await route.fetch();
      const body = await res.text();
      await route.fulfill({ response: res, body: body.replace(/"playback_url":"[^"]*"/g, '"playback_url":"/e2e-player"') });
    });
  };

  // OP199 + OP204 (DEC-218 Q8, user 2026-12-04: 10 s): page time is not watching.
  const CANT = "This video can't play right now. Check your connection and press Try again.";
  test('a player that sends nothing: after 10 s a message with Try again, "Watched 0%", Mark complete stays off, nothing counts', async ({ page }) => {
    await withPlayerPage(page);
    const l = await openLesson(page, await videoLesson());
    await markButton(page).waitFor();
    await expect(page.getByText(CANT)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(page.getByText('Watched 0% of this lesson')).toBeVisible();
    await expect(page.getByText('Ready to mark complete')).toHaveCount(0);
    await expect(markButton(page)).toBeDisabled();
    await page.waitForTimeout(5_000);
    await expect(markButton(page)).toBeDisabled();
    expect(await l.status()).not.toBe('completed');

    // Try again: the message goes, and comes back while the player is still silent.
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText(CANT)).toHaveCount(0);
    await expect(page.getByText(CANT)).toBeVisible({ timeout: 15_000 });
    await expect(markButton(page)).toBeDisabled();
  });

  test('a working player not played yet: Mark complete stays locked, as before', async ({ page }) => {
    await withPlayerPage(page);
    await openLesson(page, await videoLesson());
    await markButton(page).waitFor();
    // From inside the player frame, as the real player does (SEC75: other windows are ignored).
    const player = await (await page.locator('iframe.vid-iframe').elementHandle())!.contentFrame();
    await player!.evaluate(() => window.parent.postMessage(JSON.stringify({ context: 'player.js', event: 'ready' }), '*'));
    await page.waitForTimeout(11_000);
    await expect(markButton(page)).toBeDisabled();
    await expect(page.getByText(CANT)).toHaveCount(0); // OP199: a player that answers gets no message
  });

  // OP182 (DEC-222 answer 3a): the click goes through our server, which records it and sends the new
  // tab on to the site; the app shows the lesson done with no warning.
  test('external link: the click goes through our server, which completes the lesson, then the site opens', async ({ page, context }) => {
    const lesson = await lessonFor('external_link', async (id) =>
      ok(await admin.put(`/api/v1/admin/lessons/${id}/external-link`, { data: { external_url: 'https://example.com/guide', button_label: 'Open guide' } })),
    );
    const l = await openLesson(page, lesson);
    await context.route('https://example.com/**', (route) => route.fulfill({ status: 200, body: 'guide' }));
    const button = page.getByRole('link', { name: 'Open guide' }).first();
    await expect(button).toHaveAttribute('href', /^\/api\/v1\/learner\/link\/[\w-]+\.[\w-]+$/);
    const [site] = await Promise.all([context.waitForEvent('page'), button.click()]);
    await site.waitForURL('https://example.com/guide');
    await site.close();
    await expect.poll(() => l.status()).toBe('completed');
    await expect(page.locator('app-mark-complete-button button:visible').first()).toHaveAttribute('aria-label', /completed/i);
    await expect(page.locator('.p-toast-message')).toHaveCount(0);
  });

  test('text: the end of a short article is reached, then the lesson completes by itself with no warning', async ({ page }) => {
    const lesson = await lessonFor('text', async (id) =>
      ok(await admin.patch(`/api/v1/admin/lessons/${id}/text`, { data: { content_html: '<p>A short article.</p>' } })),
    );
    const l = await openLesson(page, lesson);
    await expect.poll(() => l.status()).toBe('completed');
    await expect(page.locator('.p-toast-message')).toHaveCount(0);
  });

  // OP164 to OP166 (batch 2): the lesson's Completion switch Off = done as soon as the learner opens it.
  test('Completion switch off: the lesson is done as soon as it opens, ticked in the list, no "more to unlock"', async ({ page, context }) => {
    await context.route('https://www.youtube.com/**', (route) => route.fulfill({ status: 200, body: '' }));
    let secondId = '';
    const lesson = await lessonFor('youtube', async (id) => {
      await ok(await admin.put(`/api/v1/admin/lessons/${id}/youtube`, { data: { youtube_url: 'https://youtu.be/abcdefghijk' } }));
      await ok(await admin.patch(`/api/v1/admin/lessons/${id}`, { data: { complete_on_open: true } }));
      // A second lesson, so opening the first does not finish the course.
      const first = await ok(await admin.get(`/api/v1/admin/lessons/${id}`));
      const second = await ok(await admin.post(`/api/v1/admin/modules/${first['module_id']}/lessons`, { data: { title: 'Second lesson', content_type: 'text' } }));
      secondId = second['id'];
      await ok(await admin.patch(`/api/v1/admin/lessons/${secondId}/text`, { data: { content_html: '<p>Next.</p>' } }));
    });
    const l = await openLesson(page, lesson);
    expect(await l.status()).toBe('completed');
    await expect(markButton(page)).toContainText('Completed');
    await expect(page.getByText(/more to unlock complete/)).toHaveCount(0);
    await expect(page.getByText('Done when opened').first()).toBeVisible(); // not "Watched 100%"
    await expect(page.locator('.ls-eng-thresh')).toHaveCount(0); // no 90% unlock marker
    await expect(page.getByTestId('course-done-note')).toHaveCount(0); // the course is not finished
    // The sidebar list (desktop pane) ticks it at once.
    await expect(page.locator('.ls-pane .lrow--done', { hasText: 'youtube lesson' })).toBeVisible();
  });

  test('Completion switch off on the last required lesson: opening it finishes the course; the learner stays, a note links to the course-complete page', async ({ page }) => {
    const lesson = await lessonFor('text', async (id) => {
      await ok(await admin.patch(`/api/v1/admin/lessons/${id}/text`, { data: { content_html: '<p>Only lesson.</p>' } }));
      await ok(await admin.patch(`/api/v1/admin/lessons/${id}`, { data: { complete_on_open: true } }));
    });
    const l = await openLesson(page, lesson);
    expect(await l.status()).toBe('completed');
    await expect(page.getByText('Only lesson.')).toBeVisible(); // still on the lesson (user 2026-12-04, a)
    const note = page.getByTestId('course-done-note').first();
    await expect(note).toContainText('Course complete.');
    await note.click();
    await expect(page).toHaveURL(/\/courses\/[^/]+\/complete$/);
  });

  // OP181 (DEC-222 answer 4): with YouTube tracking blocked there is no blind timer any more: after
  // 10 s a message says what to fix, with Try again; nothing counts and Mark complete stays off.
  test('YouTube with tracking blocked: a message with Try again, nothing counts, Mark complete stays off', async ({ page }) => {
    const lesson = await lessonFor('youtube', async (id) =>
      ok(await admin.put(`/api/v1/admin/lessons/${id}/youtube`, { data: { youtube_url: 'https://youtu.be/abcdefghijk', duration_seconds: 142 } })),
    );
    await page.route(/youtube(-nocookie)?\.com|ytimg\.com/, (route) => route.abort());
    const l = await openLesson(page, lesson);
    await page.locator('.yt-poster').click();
    const message = page.getByRole('alert').filter({ hasText: "We can't track your watching on this video." });
    await expect(message).toBeVisible({ timeout: 20_000 });
    await expect(message.getByRole('button', { name: 'Try again' })).toBeVisible();
    await page.waitForTimeout(20_000); // the old timer added 2% every 2.4 s
    await expect(markButton(page)).toBeDisabled();
    await expect(page.locator('.lm-eng:visible, .ls-eng:visible').first()).toContainText(/(^|\D)0%/);
    expect(await l.status()).not.toBe('completed');
  });
});
