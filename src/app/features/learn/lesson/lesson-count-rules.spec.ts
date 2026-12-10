// OP206: a PDF "minimum pages" or gallery "minimum images" rule is a count (2 of 6 pages is
// 33.33...%). Mark complete must turn on at exactly that count; a whole-number percent never
// reaches 33.33, so it used to need one page or image more than the admin set. The real lesson
// component, with the PDF and gallery viewers stubbed (only the component's own rule is tested).
import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { buildCourseDetail } from '../../../core/api/mock/learner-fixtures';
import { LearnerApiClient } from '../data/learner-api.client';
import type { LessonResponse } from '../models/learner.models';
import { LessonComponent } from './lesson.component';
import { GalleryViewerComponent } from './viewers/gallery-viewer.component';
import { PdfViewerComponent } from './viewers/pdf-viewer.component';
import { VideoViewerComponent } from './viewers/video-viewer.component';

@Component({ selector: 'app-pdf-viewer', template: '' })
class StubPdfViewer {
  readonly content = input<unknown>();
  readonly renewContent = input<unknown>();
  readonly progress = input<unknown>();
  readonly engagementChange = output<number>();
  readonly positionSave = output<unknown>();
}
@Component({ selector: 'app-gallery-viewer', template: '' })
class StubGalleryViewer {
  readonly content = input<unknown>();
  readonly renewContent = input<unknown>();
  readonly progress = input<unknown>();
  readonly immersive = input<unknown>();
  readonly engagementChange = output<number>();
  readonly positionSave = output<unknown>();
}
@Component({ selector: 'app-video-viewer', template: '' })
class StubVideoViewer {
  readonly content = input<unknown>();
  readonly progress = input<unknown>();
  readonly completed = input<unknown>();
  readonly immersive = input<unknown>();
  readonly engagementChange = output<number>();
  readonly positionSave = output<unknown>();
  flushPosition(): void { /* nothing to save */ }
}

const meta = (content_type: string) => ({
  id: 'les-x', title: 'Lesson', content_type, is_required: true, position: 1,
  duration_estimate_minutes: 5, description: '', module: { id: 'mod-1', title: 'M', position: 1 },
});
const base = { status: 'in_progress', time_spent_seconds: 0, first_accessed_at: null, last_accessed_at: null };
const navigation = { previous_lesson_id: null, next_lesson_id: null };

const pdfLesson = (pages: number, min: number | null, reached: number) => ({
  lesson: meta('pdf'), locked: false, navigation,
  content: { pdf: { storage_url: '/x.pdf', page_count: pages, min_pages_read: min, auto_complete_on_last_page: false } },
  progress: { ...base, last_page: reached, max_page_reached: reached },
}) as unknown as LessonResponse;
const images = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `i${i}`, storage_url: `/i${i}.png`, caption: null, position: i + 1 }));
const galleryLesson = (count: number, min: number | null) => ({
  lesson: meta('gallery'), locked: false, navigation,
  content: { gallery: { images: images(count), image_count: count, min_images_viewed: min } },
  progress: { ...base, position: 0, max_seen: 0 },
}) as unknown as LessonResponse;
const videoLesson = (seconds: number, seen: number) => ({
  lesson: meta('video'), locked: false, navigation,
  content: { video: { playback_url: 'https://iframe.mediadelivery.net/embed/1/abc', duration_seconds: seconds, min_watch_percent: 90 } },
  progress: { ...base, position_seconds: seen, max_seen_seconds: seen },
}) as unknown as LessonResponse;

interface Shell { markState(): string; engHint(): string; engagementPercent(): number; onEngagement(p: number): void }

async function open(lesson: LessonResponse) {
  const params = convertToParamMap({ enrolmentId: 'enr-dpdpa', lessonId: 'les-x' });
  TestBed.configureTestingModule({
    imports: [LessonComponent],
    providers: [
      provideRouter([]),
      MessageService,
      { provide: ActivatedRoute, useValue: { paramMap: of(params), snapshot: { paramMap: params } } },
      {
        provide: LearnerApiClient,
        useValue: {
          getCourse: async () => (buildCourseDetail('enr-dpdpa') as { body: unknown }).body,
          getLesson: async () => lesson,
          savePosition: async () => ({}),
        },
      },
    ],
  });
  TestBed.overrideComponent(LessonComponent, {
    remove: { imports: [PdfViewerComponent, GalleryViewerComponent, VideoViewerComponent] },
    add: { imports: [StubPdfViewer, StubGalleryViewer, StubVideoViewer] },
  });
  const fixture = TestBed.createComponent(LessonComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.componentInstance as unknown as Shell;
}

describe('LessonComponent count rules (OP206)', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('E-01 PDF minimum 2 of 6: a learner back on page 2 can mark complete', async () => {
    const c = await open(pdfLesson(6, 2, 2));
    expect(c.markState()).toBe('ready');
    expect(c.engagementPercent()).toBe(33); // the bar still shows a whole number
  });

  it('E-02 PDF minimum 2 of 6: reaching page 2 now turns Mark complete on', async () => {
    const c = await open(pdfLesson(6, 2, 1));
    expect(c.markState()).toBe('locked');
    c.onEngagement((2 / 6) * 100); // what the PDF viewer reports on page 2
    expect(c.markState()).toBe('ready');
  });

  it('E-03 gallery minimum 1 of 3: the first image on screen is enough', async () => {
    const c = await open(galleryLesson(3, 1));
    expect(c.markState()).toBe('ready');
  });

  it('E-04 the hint says a whole percent, never a long decimal', async () => {
    const c = await open(pdfLesson(6, 2, 1));
    expect(c.engHint()).toBe('17% more to unlock complete');
  });

  it('E-05 video is unchanged: whole-percent rounding still decides (89.6% of a 90% rule is ready)', async () => {
    const c = await open(videoLesson(1000, 0));
    c.onEngagement(89.6);
    expect(c.markState()).toBe('ready');
    c.onEngagement(10); // never goes down within a visit
    expect(c.engagementPercent()).toBe(90);
  });

  // OP247 (user 2026-12-10, a): the hint is the required percent minus the percent on screen, so the two add up.
  it('OP247-1 gallery 2 of 3: "Viewed 67%" with "33% more", not 34%', async () => {
    const c = await open(galleryLesson(3, null));
    c.onEngagement((2 / 3) * 100);
    expect(c.engagementPercent()).toBe(67);
    expect(c.engHint()).toBe('33% more to unlock complete');
  });

  it('OP247-2 video at 33.4% of a 90% rule: "57% more" (33 + 57 = 90)', async () => {
    const c = await open(videoLesson(1000, 0));
    c.onEngagement(33.4);
    expect(c.engagementPercent()).toBe(33);
    expect(c.engHint()).toBe('57% more to unlock complete');
  });

  it('OP247-3 just short of the rule but showing the same whole percent: at least "1% more"', async () => {
    const c = await open(galleryLesson(200, null));
    c.onEngagement((199 / 200) * 100); // 99.5 shows as 100
    expect(c.markState()).toBe('locked');
    expect(c.engHint()).toBe('1% more to unlock complete');
  });
});
