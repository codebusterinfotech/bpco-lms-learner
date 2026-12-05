// src/app/features/learn/lesson/lesson.component.ts
import { lessonProgressText, requiredProgress } from '../shared/lesson-progress-text';
import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { LearnerApiClient } from '../data/learner-api.client';
import type {
  CompleteResponse,
  ContentType,
  CourseDetailResponse,
  LessonFetchResponse,
  LessonResponse,
  ModuleNode,
  PositionSaveBody,
  PositionSaveReply,
} from '../models/learner.models';
import { ContentPillComponent } from '../shared/components/content-pill.component';
import { MarkCompleteButtonComponent } from '../shared/components/mark-complete-button.component';
import { SkeletonComponent } from '../shared/components/skeleton.component';
import { CONTENT_TYPE_META, formatClipLength, formatDurationMinutes } from '../tokens/content-types';
import {
  ENGAGEMENT_THRESHOLDS,
  ENGAGEMENT_TOOLTIP,
  effectiveThreshold,
  markCompleteState,
} from '../tokens/engagement';
import { CurriculumTreeComponent } from '../course/curriculum-tree.component';
import { AudioViewerComponent } from './viewers/audio-viewer.component';
import { ExternalLinkViewerComponent } from './viewers/external-link-viewer.component';
import { GalleryViewerComponent } from './viewers/gallery-viewer.component';
import { LockedViewerComponent } from './viewers/locked-viewer.component';
import { PdfViewerComponent } from './viewers/pdf-viewer.component';
import { QuizIntroViewerComponent } from './viewers/quiz-intro-viewer.component';
import { TextViewerComponent } from './viewers/text-viewer.component';
import { VideoViewerComponent } from './viewers/video-viewer.component';
import { YoutubeViewerComponent } from './viewers/youtube-viewer.component';
import { withMediaLength } from './lesson-length';
import { MetaLinePipe } from '../shared/pipes/meta-line.pipe';
import { lessonLockText } from '../shared/lock-text';

/** OP182: an External link completion sent before the click was recorded is tried again at most this often. */
const MAX_AUTO_RETRIES = 3;
/** OP182: the wait before asking again whether a link click has reached the server. */
const LINK_RETRY_MS = 1500;

/** OP206: the same count worked out twice (viewer and rule) can differ in the last binary digit. */
const COUNT_TOLERANCE = 1e-9;

/**
 * Lesson runtime shell + content dispatcher (L03–L09 desktop, M03–M09 mobile,
 * L13 locked). Desktop keeps the app-shell sidebar and renders a persistent
 * curriculum pane + lesson main (breadcrumb, type pill, player, engagement bar,
 * About). Mobile is immersive: back/title/drawer topbar + full-bleed viewer +
 * sticky lesson info + action bar (Prev / Mark complete / Next). The content
 * viewers report engagement up; this shell owns the Mark Complete state machine.
 */
@Component({
  selector: 'app-lesson',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MetaLinePipe, 
    NgTemplateOutlet,
    RouterLink,
    SkeletonComponent,
    ContentPillComponent,
    MarkCompleteButtonComponent,
    CurriculumTreeComponent,
    VideoViewerComponent,
    AudioViewerComponent,
    PdfViewerComponent,
    TextViewerComponent,
    GalleryViewerComponent,
    YoutubeViewerComponent,
    ExternalLinkViewerComponent,
    QuizIntroViewerComponent,
    LockedViewerComponent,
  ],
  templateUrl: './lesson.component.html',
  styleUrl: './lesson.component.scss',
})
export class LessonComponent {
  private readonly api = inject(LearnerApiClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(MessageService);

  /** Pending mid-course auto-advance to the next lesson (see markComplete). Held
   *  so it can be cancelled on destroy / manual advance / a superseding load. */
  private advanceTimer: ReturnType<typeof setTimeout> | null = null;
  /** OP182: an External link completion sent before the click reached the server, tried again. */
  private autoRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private autoRetries = 0;

  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly enrolmentId = computed(() => this.params().get('enrolmentId') ?? '');
  protected readonly lessonId = computed(() => this.params().get('lessonId') ?? '');

  protected readonly course = signal<CourseDetailResponse | null>(null);
  protected readonly lessonData = signal<LessonFetchResponse | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  /** OP209: 404 for the course (deleted, or a wrong link) or only for this lesson (deleted): no Try again. */
  protected readonly gone = signal<'course' | 'lesson' | null>(null);

  /** OP206: what the viewer reported, not rounded (2 of 6 pages is 33.33...). */
  private readonly engagementExact = signal(0);
  /** The whole percent the bar and the text show. */
  protected readonly engagementPercent = computed(() => Math.round(this.engagementExact()));
  /** OP206: the value the rule is checked against. PDF and gallery rules are counts (pages,
   *  images), so the exact share decides; a whole number never reaches 33.33 and needed one page
   *  more than the admin set. Time-based types keep the whole percent, as before. */
  private readonly ruleEngagement = computed(() => {
    const ct = this.contentType();
    return ct === 'pdf' || ct === 'gallery' ? this.engagementExact() + COUNT_TOLERANCE : this.engagementPercent();
  });
  protected readonly completedLocal = signal(false);
  protected readonly celebrating = signal(false);
  protected readonly drawerOpen = signal(false);
  protected readonly marking = signal(false);

  /** Drives the desktop (pane + main) vs mobile (immersive) branch so only one
   *  viewer instance — and its playback timer — mounts at a time. */
  protected readonly isMobile = signal(false);

  // ---- derived lesson facts -------------------------------------------------
  protected readonly meta = computed(() => this.lessonData()?.lesson ?? null);
  protected readonly isLocked = computed(() => this.lessonData()?.locked === true);
  protected readonly unlocked = computed<LessonResponse | null>(() => {
    const l = this.lessonData();
    return l && !l.locked ? l : null;
  });
  protected readonly contentType = computed<ContentType | null>(() => this.meta()?.content_type ?? null);
  protected readonly modules = computed<ModuleNode[]>(() => this.course()?.modules ?? []);
  protected readonly courseTitle = computed(() => this.course()?.course.title ?? '');
  protected readonly progressPercent = computed(() => this.course()?.enrolment.progress_percent ?? 0);
  protected readonly totalLessons = computed(() =>
    this.modules().reduce((n, m) => n + m.lessons.length, 0),
  );
  protected readonly completedLessons = computed(() =>
    this.modules().reduce((n, m) => n + m.lessons.filter((l) => l.status === 'completed').length, 0),
  );
  /** LF59: "1 of 4 required lessons", like the percent. */
  protected readonly progressText = computed(() => {
    const p = requiredProgress(this.modules().flatMap((m) => m.lessons));
    return lessonProgressText(p.done, p.required, p.hasOptional);
  });
  protected readonly courseDurationLabel = computed(() =>
    formatDurationMinutes(this.course()?.course.duration_estimate_minutes ?? 0),
  );

  /** Lesson index within its module + total, for "Module N · Lesson i of n". */
  protected readonly modulePos = computed(() => this.meta()?.module.position ?? 0);
  protected readonly lessonPlace = computed(() => {
    const id = this.lessonId();
    for (const m of this.modules()) {
      const idx = m.lessons.findIndex((l) => l.id === id);
      if (idx >= 0) return { index: idx + 1, count: m.lessons.length };
    }
    return { index: this.meta()?.position ?? 1, count: 0 };
  });

  protected readonly prevId = computed(() => this.unlocked()?.navigation.previous_lesson_id ?? null);
  protected readonly nextId = computed(() => this.unlocked()?.navigation.next_lesson_id ?? null);

  /** Next lesson resolved against the curriculum tree, for the Overview "Up next"
   *  card + mobile info sheet. Null when there's no next lesson (end of course) or
   *  it isn't in the loaded tree; `locked` drives the disabled/greyed variant. */
  protected readonly upNext = computed<{ id: string; title: string; contentType: ContentType; locked: boolean; lockText: string } | null>(() => {
    const id = this.nextId();
    if (!id) return null;
    for (const m of this.modules()) {
      const l = m.lessons.find((x) => x.id === id);
      // OP207: the lock line follows the real reason (desktop Overview and the phone info sheet).
      if (l) return { id: l.id, title: l.title, contentType: l.content_type, locked: l.locked, lockText: lessonLockText(l, this.accessEnded()) };
    }
    return null;
  });

  /** Prev/next lessons resolved against the curriculum tree for the footer nav
   *  cards: `title` fills the eyebrow+title card, `locked` drives the disabled /
   *  lock treatment on the Next card. Null at the ends of the course (no card). */
  protected readonly prevLesson = computed(() => this.findLesson(this.prevId()));
  protected readonly nextLesson = computed(() => this.findLesson(this.nextId()));
  private findLesson(id: string | null): { id: string; title: string; locked: boolean } | null {
    if (!id) return null;
    for (const m of this.modules()) {
      const l = m.lessons.find((x) => x.id === id);
      if (l) return { id: l.id, title: l.title, locked: l.locked };
    }
    return null;
  }

  protected readonly completed = computed(
    () => this.completedLocal() || this.unlocked()?.progress.status === 'completed',
  );
  /** Enrolment access has ended (cancelled/expired): the course is read-only —
   *  Mark Complete + quiz start are disabled, but already-completed lessons stay
   *  reviewable (L02 "Access ended" state). */
  protected readonly accessEnded = computed(() => {
    const s = this.course()?.enrolment.status;
    return s === 'cancelled' || s === 'expired';
  });
  /** OP164 to OP166: the lesson's Completion switch is Off: opening it completes it, no rule. */
  protected readonly completeOnOpen = computed(() => !!this.unlocked()?.complete_on_open);
  /** OP164 (user 2026-12-04, a): opening this last required lesson finished the course; the learner
   *  stays on the lesson and a note links to the course-complete page. */
  protected readonly openedCourseDone = signal(false);
  protected readonly markState = computed(() => {
    const ct = this.contentType();
    if (!ct) return 'locked' as const;
    // No rule: the server already completed it on opening; if not (e.g. it failed), the button works at once.
    if (this.completeOnOpen() && !this.completed()) return 'ready' as const;
    // OP199: a video player that sends nothing earns nothing; the button follows the rule like any other.
    return markCompleteState(ct, this.ruleEngagement(), this.completed(), this.configuredThreshold());
  });
  /** Position (0–100) of the dashed unlock-point marker on the engagement bar,
   *  reusing the same ENGAGEMENT_THRESHOLDS source of truth that gates Mark
   *  Complete. Boolean-metric types (text/external_link) unlock at 100%, so the
   *  marker sits at the far right; null for quiz (no engagement bar rendered). */
  protected readonly engagementThreshold = computed<number | null>(() => {
    const ct = this.contentType();
    if (!ct || this.completeOnOpen()) return null; // OP164: no unlock point when there is no rule
    const t = ENGAGEMENT_THRESHOLDS[ct];
    if (!t) return null;
    if (t.threshold === true) return 100;
    return effectiveThreshold(t.threshold, this.configuredThreshold());
  });
  protected readonly isQuiz = computed(() => this.contentType() === 'quiz');
  /** Whether the active lesson actually has a renderable content payload (vs. the
   *  "content isn't available yet" placeholder). Drives suppression of the
   *  engagement tracker for lessons an admin hasn't finished configuring. */
  protected readonly contentAvailable = computed(() => {
    if (this.isLocked()) return false;
    switch (this.contentType()) {
      case 'video': return !!this.videoContent();
      case 'audio': return !!this.audioContent();
      case 'pdf': return !!this.pdfContent();
      case 'text': return !!this.textContent();
      case 'gallery': return !!this.galleryContent();
      case 'youtube': return !!this.youtubeContent();
      case 'external_link': return !!this.externalContent();
      case 'quiz': return !!this.quizContent();
      default: return false;
    }
  });
  /** Mobile immersive stage: document-like content (text/pdf/audio/link/quiz/locked)
   *  and any unavailable placeholder get a light, scrollable surface; video/youtube
   *  get the dark full-bleed stage; gallery gets its rose identity backdrop. The
   *  audio + gallery viewers paint their own branded panels, so they ride a neutral
   *  surface here rather than the dark video stage. */
  protected readonly isGalleryStage = computed(
    () => this.contentType() === 'gallery' && !!this.galleryContent(),
  );
  /** External-link mobile stage: a slate backdrop with a centred compact card (M09),
   *  not the padded scroll surface. */
  protected readonly isLinkStage = computed(
    () => this.contentType() === 'external_link' && !!this.externalContent(),
  );
  /** Audio mobile stage: the purple identity gradient goes edge-to-edge and the
   *  viewer fills + centres the player (no padded cream surface / dead space). */
  protected readonly isAudioStage = computed(
    () => this.contentType() === 'audio' && !!this.audioContent(),
  );
  /** Text rides the padded (block, overflow-y:auto) stage — a bounded scroll
   *  container — so the immersive reading card fills it and the prose scrolls
   *  internally. (A flex stage would let the tall prose push the stage past the
   *  viewport and shove the footer off-screen.) The immersive card itself goes
   *  edge-to-edge white, covering the padded cream surface, so no gap remains. */
  protected readonly isPaddedStage = computed(() => {
    if (this.isLocked()) return true;
    const ct = this.contentType();
    if (ct === 'text' || ct === 'pdf' || ct === 'quiz') return true;
    if (ct === 'audio' && !this.audioContent()) return true; // unavailable placeholder
    if (ct === 'external_link' && !this.externalContent()) return true; // unavailable placeholder
    if (ct === 'video' && !this.videoContent()) return true;
    if (ct === 'gallery' && !this.galleryContent()) return true;
    if (ct === 'youtube' && !this.youtubeContent()) return true;
    return false;
  });
  protected readonly engagementTooltip = computed(() => {
    const ct = this.contentType();
    if (!ct) return '';
    const cfg = this.configuredThreshold();
    // Reflect the admin-configured threshold in the tooltip for numeric media
    // (the static map wording assumes the frozen default).
    if (cfg != null) {
      if (ct === 'video' || ct === 'youtube') return `Watch at least ${cfg}% to mark complete`;
      if (ct === 'audio') return `Listen to at least ${cfg}% to mark complete`;
    }
    return ENGAGEMENT_TOOLTIP[ct];
  });
  protected readonly typeLabel = computed(() => {
    const ct = this.contentType();
    return ct ? CONTENT_TYPE_META[ct].label : '';
  });

  protected readonly engLead = computed(() => {
    const ct = this.contentType();
    if (!ct) return '';
    if (this.completeOnOpen()) return 'Done when opened'; // OP164: nothing to watch, read or view
    const verb =
      ct === 'audio' ? 'Listened to'
      : ct === 'text' ? 'Read'
      : ct === 'pdf' || ct === 'gallery' ? 'Viewed'
      : ct === 'external_link' ? 'Reviewed'
      : 'Watched';
    const pct = this.completed() ? 100 : this.engagementPercent();
    return `${verb} ${pct}% of this lesson`;
  });
  protected readonly engHint = computed(() => {
    if (this.completed()) return 'Lesson complete';
    if (this.markState() === 'ready') return 'Ready to mark complete';
    const ct = this.contentType();
    if (!ct) return '';
    const t = ENGAGEMENT_THRESHOLDS[ct];
    if (!t || t.threshold === true) return 'Finish to unlock complete';
    const eff = effectiveThreshold(t.threshold, this.configuredThreshold());
    // OP206: a PDF or gallery minimum is a fraction of 100 (2 of 6 pages = 33.33), so round up to a whole percent.
    const remain = Math.max(0, Math.ceil(eff - this.ruleEngagement()));
    return `${remain}% more to unlock complete`;
  });

  /** "13 min 24 sec" / "22 sec" from a media clip, else "14 min" from the estimate (LF28: same words as the sidebar). */
  protected readonly durationLabel = computed(() => {
    const c = this.content();
    const secs =
      c && 'video' in c ? c.video.duration_seconds : c && 'audio' in c ? c.audio.duration_seconds : null;
    if (secs != null && secs > 0) return formatClipLength(secs);
    const mins = this.meta()?.duration_estimate_minutes;
    return mins != null ? formatDurationMinutes(mins) : '';
  });

  // ---- typed content slices (union discriminated on content_type) -----------
  private readonly content = computed(() => this.unlocked()?.content ?? null);
  protected readonly videoContent = computed(() => { const c = this.content(); return c && 'video' in c ? c.video : null; });
  protected readonly pdfContent = computed(() => { const c = this.content(); return c && 'pdf' in c ? c.pdf : null; });
  protected readonly textContent = computed(() => { const c = this.content(); return c && 'text' in c ? c.text : null; });
  protected readonly audioContent = computed(() => { const c = this.content(); return c && 'audio' in c ? c.audio : null; });
  protected readonly galleryContent = computed(() => { const c = this.content(); return c && 'gallery' in c ? c.gallery : null; });
  protected readonly youtubeContent = computed(() => { const c = this.content(); return c && 'youtube' in c ? c.youtube : null; });
  protected readonly externalContent = computed(() => { const c = this.content(); return c && 'external_link' in c ? c.external_link : null; });

  // ---- fresh file links (SEC61 / DEC-76) ------------------------------------
  /** The open lesson's content again, with new signed file links; nothing else changes. */
  private async freshContent(): Promise<LessonResponse['content'] | null> {
    const lesson = await this.api.getLesson(this.enrolmentId(), this.lessonId());
    return lesson.locked ? null : lesson.content;
  }
  protected readonly renewPdf = () => this.freshContent().then((c) => (c && 'pdf' in c ? c.pdf : null));
  protected readonly renewAudio = () => this.freshContent().then((c) => (c && 'audio' in c ? c.audio : null));
  protected readonly renewGallery = () => this.freshContent().then((c) => (c && 'gallery' in c ? c.gallery : null));
  protected readonly quizContent = computed(() => { const c = this.content(); return c && 'quiz' in c ? c.quiz : null; });
  /** Admin-configured per-lesson unlock threshold for numeric-metric media
   *  (video/audio/youtube min_watch/listen_percent). null → use the frozen
   *  default in ENGAGEMENT_THRESHOLDS. Source of truth for both the Mark Complete
   *  gate and the engagement-bar unlock marker. */
  protected readonly configuredThreshold = computed<number | null>(() => {
    switch (this.contentType()) {
      case 'video': return this.videoContent()?.min_watch_percent ?? null;
      case 'audio': return this.audioContent()?.min_listen_percent ?? null;
      case 'youtube': return this.youtubeContent()?.min_watch_percent ?? null;
      case 'pdf': {
        // min_pages_read (page count) → percent of the document.
        const p = this.pdfContent();
        const pages = p?.page_count ?? 0;
        return p?.min_pages_read != null && pages > 0 ? (p.min_pages_read / pages) * 100 : null;
      }
      case 'gallery': {
        // min_images_viewed (image count) → percent of the gallery.
        const g = this.galleryContent();
        const total = g?.image_count ?? g?.images?.length ?? 0;
        return g?.min_images_viewed != null && total > 0 ? (g.min_images_viewed / total) * 100 : null;
      }
      default: return null;
    }
  });

  /** The time-based viewer on screen, whose saves wait for a cadence (others save at once). Video and
   *  audio also take the server's reply to their saves (OP200). */
  private readonly viewer = viewChild<{
    flushPosition(): void;
    serverCount?(reply: PositionSaveReply | null, sent: PositionSaveBody): number | null;
  }>('viewer');
  /** Position saves still on their way. */
  private readonly pendingSaves = new Set<Promise<void>>();

  constructor() {
    if (typeof window !== 'undefined' && window.matchMedia) {
      // Phone layout on phones AND tablets (<=1023px); desktop layout from 1024px.
      const mq = window.matchMedia('(max-width: 1023px)');
      this.isMobile.set(mq.matches);
      mq.addEventListener('change', (e) => this.isMobile.set(e.matches));
    }
    // Re-load whenever the lesson id changes (same route, param-only nav).
    effect(() => {
      const eid = this.enrolmentId();
      const lid = this.lessonId();
      if (eid && lid) void this.load(eid, lid);
    });
    // Never fire a queued auto-advance after the shell is torn down.
    this.destroyRef.onDestroy(() => this.clearAdvance());
  }

  private clearAdvance(): void {
    if (this.advanceTimer) {
      clearTimeout(this.advanceTimer);
      this.advanceTimer = null;
    }
    if (this.autoRetryTimer) {
      clearTimeout(this.autoRetryTimer);
      this.autoRetryTimer = null;
    }
  }

  private async load(eid: string, lid: string): Promise<void> {
    // A load supersedes any pending auto-advance from the lesson we're leaving.
    this.clearAdvance();
    this.autoRetries = 0;
    this.loading.set(true);
    this.error.set(false);
    this.engagementExact.set(0);
    this.completedLocal.set(false);
    this.openedCourseDone.set(false);
    this.celebrating.set(false);
    this.drawerOpen.set(false);
    this.gone.set(null);
    try {
      const [courseRes, lessonRes] = await Promise.allSettled([
        // Course is cached-ish per enrolment; a re-fetch is cheap and keeps the
        // curriculum tree progress fresh after completing a lesson.
        this.api.getCourse(eid),
        this.api.getLesson(eid, lid),
      ]);
      // OP209: tell a course that is gone from a lesson that is gone from any other failure.
      const is404 = (r: PromiseSettledResult<unknown>) => r.status === 'rejected' && (r.reason as HttpErrorResponse)?.status === 404;
      if (courseRes.status === 'rejected' || lessonRes.status === 'rejected') {
        if (is404(courseRes)) this.gone.set('course');
        else if (courseRes.status === 'fulfilled' && is404(lessonRes)) this.gone.set('lesson');
        else this.error.set(true);
        return;
      }
      const course = courseRes.value;
      const lesson = lessonRes.value;
      // OP205: the list was fetched alongside the lesson, before the server saved the clip length.
      this.course.set(lesson.locked ? course : withMediaLength(course, lid, clipSeconds(lesson)));
      this.lessonData.set(lesson);
      if (!lesson.locked) {
        this.engagementExact.set(initialEngagement(lesson));
        if (lesson.complete_on_open) {
          // OP164: the server completed it while sending it, so the list fetched alongside is one step
          // behind: fetch it again for the tick and the progress count.
          this.openedCourseDone.set(!!lesson.course_completed);
          void this.api.getCourse(eid).then((fresh) => { if (this.lessonId() === lid) this.course.set(fresh); }).catch(() => {});
        }
      }
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  // ---- viewer callbacks -----------------------------------------------------
  protected onEngagement(pct: number): void {
    // Monotonic — engagement never decreases within a session.
    // OP206: kept exact; the bar rounds it, and PDF and gallery rules compare the exact count.
    this.engagementExact.update((cur) => Math.max(cur, Math.min(100, pct)));
  }
  protected onPositionSave(body: PositionSaveBody): void {
    const lid = this.lessonId();
    const save: Promise<void> = this.api.savePosition(this.enrolmentId(), lid, body).then((reply) => {
      // OP200 (user 2026-12-04 a): when the server counted less, the bar goes down to its number.
      if (this.lessonId() !== lid || this.completed()) return;
      const pct = this.viewer()?.serverCount?.(reply, body);
      if (pct != null) this.engagementExact.set(Math.min(100, pct));
    }, () => {
      // Position saves fire on a cadence for time-based viewers, so a toast would spam; the next
      // save or Mark complete tells. (OP182: the External link no longer saves here.)
    }).finally(() => this.pendingSaves.delete(save));
    this.pendingSaves.add(save);
    this.maybeAutoComplete(body);
  }

  /**
   * LF29: the admin's auto-complete setting. A text lesson completes when the learner reaches the
   * end of the article; a PDF when its page rule is met. onAutoComplete only acts when Mark
   * complete would be enabled, waits for this save, keeps the learner on the lesson, and the
   * server still checks the rule.
   */
  private maybeAutoComplete(body: PositionSaveBody): void {
    const c = this.content();
    // OP166: Text with the switch On completes at the end (Off is already done on opening).
    const textEnd = !!c && 'text' in c && 'scrolled_to_bottom' in body && body.scrolled_to_bottom;
    const pdfPage = !!c && 'pdf' in c && !!c.pdf?.auto_complete_on_last_page && 'max_page_reached' in body;
    if (textEnd || pdfPage) setTimeout(() => this.onAutoComplete()); // after this turn's engagement update
  }

  /** @param opts.advance when false (auto-complete on external-link open), stay on
   *  the just-completed lesson — don't whisk the learner away while they're reading
   *  the resource in the other tab. Defaults to true (normal button behaviour). */
  protected async markComplete(opts?: { advance?: boolean; auto?: boolean }): Promise<void> {
    if (this.accessEnded() || this.markState() !== 'ready' || this.marking()) return;
    const advance = opts?.advance !== false;
    this.marking.set(true);
    try {
      // The server checks the saved position, so it must have the latest one first.
      this.viewer()?.flushPosition();
      await Promise.all([...this.pendingSaves]);
      const res: CompleteResponse = await this.api.markComplete(this.enrolmentId(), this.lessonId(), {
        method: 'engagement',
      });
      this.completedLocal.set(true);
      this.celebrating.set(true);
      setTimeout(() => this.celebrating.set(false), 1400);
      // Refresh the curriculum tree so the sidebar reflects the new completion
      // (checkmark + progress count) and any lessons this just unlocked (drip).
      void this.api.getCourse(this.enrolmentId()).then((c) => this.course.set(c)).catch(() => {});
      if (!advance) {
        // Auto-complete on link-open: leave the learner on the completed lesson.
      } else if (res.course_completed) {
        // Final required lesson: route to the course completion celebration.
        setTimeout(() => void this.router.navigate(['/courses', this.enrolmentId(), 'complete']), 900);
      } else if (res.next_lesson_id) {
        // Mid-course: the button now reads "Next lesson →" (markState 'done' +
        // hasNext); auto-advance to the server's next lesson after the beat.
        const next = res.next_lesson_id;
        this.advanceTimer = setTimeout(() => {
          this.advanceTimer = null;
          this.goTo(next);
        }, 800);
      }
    } catch (e) {
      const body = (e as HttpErrorResponse)?.error;
      const code = (body?.code ?? body?.error?.code) as string | undefined;
      // OP182: an External link's click reaches our server in the new tab, a moment after this call.
      const linkClickOnItsWay = this.contentType() === 'external_link';
      if (code === 'completion_rule_not_met' && opts?.auto && linkClickOnItsWay && this.autoRetries < MAX_AUTO_RETRIES) {
        // No warning: wait for the click to be recorded, then complete by itself.
        this.autoRetries += 1;
        const lid = this.lessonId();
        this.autoRetryTimer = setTimeout(() => {
          this.autoRetryTimer = null;
          if (this.lessonId() === lid) this.onAutoComplete();
        }, LINK_RETRY_MS);
      } else if (code === 'completion_rule_not_met') {
        // Skipped ahead, or too quick: the server's own message says what is left.
        this.toast.add({ severity: 'warn', summary: (body?.message ?? body?.error?.message) as string, life: 6000 });
      } else if (code === 'enrolment_not_active') {
        this.toast.add({ severity: 'error', summary: 'This course is no longer active. Contact your admin.', life: 5000 });
        void this.router.navigate(['/courses']);
      } else if (code === 'lesson_locked') {
        // Drip re-locked this lesson server-side — refetch so the locked viewer shows.
        this.toast.add({ severity: 'warn', summary: 'This lesson is locked.', life: 5000 });
        void this.load(this.enrolmentId(), this.lessonId());
      } else {
        this.toast.add({ severity: 'error', summary: "We couldn't mark this lesson complete. Please try again.", life: 5000 });
      }
      // Otherwise the button stays in its ready state so the learner can retry.
    } finally {
      this.marking.set(false);
    }
  }

  /** The external-link viewer opened the resource → auto-mark the lesson complete
   *  (engagement was just set to 100 synchronously, so markState is 'ready').
   *  advance:false keeps the learner on this lesson instead of navigating away
   *  while they read the link in the new tab. No-ops if already completed. */
  protected onAutoComplete(): void {
    if (this.completed() || this.markState() !== 'ready') return;
    void this.markComplete({ advance: false, auto: true });
  }

  /** Action-bar Mark Complete click. Pre-completion this marks the lesson
   *  complete; once completed mid-course the same button reads "Next lesson →",
   *  so a click advances immediately (pre-empting the queued auto-advance). */
  protected onMarkClick(): void {
    if (this.accessEnded()) return;
    if (this.markState() === 'done') {
      this.clearAdvance();
      this.goTo(this.nextId());
      return;
    }
    void this.markComplete();
  }

  protected goTo(id: string | null): void {
    if (id) void this.router.navigate(['/courses', this.enrolmentId(), 'lessons', id]);
  }
  protected readonly infoOpen = signal(false);
  protected openDrawer(): void { this.drawerOpen.set(true); }
  protected closeDrawer(): void { this.drawerOpen.set(false); }

  /** The ⓘ button that opened the info sheet, so focus returns to it on close. */
  private infoTrigger: HTMLElement | null = null;
  private infoTouchStartY = 0;
  protected openInfo(ev?: Event): void {
    const t = ev?.currentTarget;
    this.infoTrigger = t instanceof HTMLElement ? t : null;
    this.infoOpen.set(true);
  }
  protected closeInfo(): void {
    this.infoOpen.set(false);
    const t = this.infoTrigger;
    this.infoTrigger = null;
    // Return focus to the ⓘ trigger after the sheet leaves the DOM (a11y).
    if (t) setTimeout(() => t.focus());
  }

  /** OP95: Escape does what tapping the backdrop does (drawer first, then the info sheet). */
  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.drawerOpen()) this.closeDrawer();
    else if (this.infoOpen()) this.closeInfo();
  }
  /** Swipe-down-to-close on the sheet grip: close if dragged down > ~60px. */
  protected onInfoTouchStart(e: TouchEvent): void {
    this.infoTouchStartY = e.touches[0]?.clientY ?? 0;
  }
  protected onInfoTouchEnd(e: TouchEvent): void {
    const endY = e.changedTouches[0]?.clientY ?? 0;
    if (endY - this.infoTouchStartY > 60) this.closeInfo();
  }
}

/** OP205: the real clip length of an open video or audio lesson, if the server knows it. */
function clipSeconds(l: LessonResponse): number | null {
  if (l.locked) return null;
  const c = l.content;
  if (c && 'video' in c) return c.video?.duration_seconds ?? null;
  if (c && 'audio' in c) return c.audio?.duration_seconds ?? null;
  return null;
}

/** Seed the engagement bar from saved progress so a returning learner isn't at 0%. */
function initialEngagement(l: LessonResponse): number {
  const p = l.progress;
  if ('max_seen_seconds' in p && 'video' in l.content) {
    return pct(p.max_seen_seconds, l.content.video.duration_seconds);
  }
  if ('max_seen_seconds' in p && 'audio' in l.content) {
    return pct(p.max_seen_seconds, l.content.audio.duration_seconds);
  }
  if ('max_page_reached' in p && 'pdf' in l.content) {
    return share(p.max_page_reached, l.content.pdf.page_count); // OP206: exact
  }
  if ('scrolled_to_bottom' in p) return p.scrolled_to_bottom ? 100 : 0;
  if ('max_seen' in p && 'gallery' in l.content) {
    return share(p.seen?.length ?? 1, l.content.gallery.images.length); // OP206: exact; OP180: images opened
  }
  if ('max_percent' in p) return Math.round(p.max_percent);
  if ('link_confirmed' in p) return p.link_confirmed ? 100 : 0;
  return 0;
}
/** OP206: n of d as an exact percent (at most 100), for count rules. */
function share(n: number, d: number | null): number {
  return d && d > 0 ? Math.min(100, (n / d) * 100) : 0;
}
function pct(n: number, d: number | null): number {
  return d && d > 0 ? Math.min(100, Math.round((n / d) * 100)) : 0;
}
