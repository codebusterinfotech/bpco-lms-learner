// src/app/features/learn/course/course-shell.component.ts
import { lessonProgressText, requiredProgress } from '../shared/lesson-progress-text';
import { completedDue } from './due-state';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CertCardComponent } from '../certificates/cert-card.component';
import { LearnerApiClient } from '../data/learner-api.client';
import type { CertificateListItem, CourseDetailResponse, DripMode, EnrolmentStatus, LessonNode, ModuleNode } from '../models/learner.models';
import { SkeletonComponent } from '../shared/components/skeleton.component';
import { DurationPipe } from '../shared/pipes/duration.pipe';
import { CurriculumTreeComponent } from './curriculum-tree.component';
import { MetaLinePipe } from '../shared/pipes/meta-line.pipe';
import { moduleLockText } from '../shared/lock-text';

interface CurrentLessonRef {
  lessonId: string;
  lessonTitle: string;
  moduleTitle: string;
  modulePosition: number;
  indexInModule: number;
  moduleLessonCount: number;
}

/**
 * Course shell (L02 desktop two-pane / M02 mobile single column). Desktop: a
 * sticky curriculum pane beside the hero + meta strip + module overview grid.
 * Mobile: hero card + meta tiles + expandable About + curriculum accordion + a
 * sticky Resume bar. Both consume one GET /learner/courses/{enrolmentId}.
 */
@Component({
  selector: 'app-course-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MetaLinePipe, DatePipe, NgTemplateOutlet, RouterLink, SkeletonComponent, DurationPipe, CurriculumTreeComponent, CertCardComponent],
  templateUrl: './course-shell.component.html',
  styleUrl: './course-shell.component.scss',
})
export class CourseShellComponent {
  private readonly api = inject(LearnerApiClient);
  private readonly route = inject(ActivatedRoute);

  protected readonly enrolmentId = signal<string>(this.route.snapshot.paramMap.get('enrolmentId') ?? '');
  protected readonly data = signal<CourseDetailResponse | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  /** OP209: the course reply was 404 (course deleted, or a wrong link): no Try again. */
  protected readonly gone = signal(false);
  protected readonly aboutExpanded = signal(false);
  /** Whether the (clamped) About text actually overflows 5 lines — gates the toggle. */
  protected readonly aboutOverflow = signal(false);
  private readonly aboutEl = viewChild<ElementRef<HTMLElement>>('aboutText');
  /** Desktop full_description (below "Modules in this course"): 5-line clamp + Show more/less. */
  protected readonly fullDescExpanded = signal(false);
  protected readonly fullDescOverflow = signal(false);
  private readonly fullDescEl = viewChild<ElementRef<HTMLElement>>('fullDescEl');
  /** Issued certificate for this course (shown above "Continue where you left off"). */
  protected readonly certificate = signal<CertificateListItem | null>(null);
  protected readonly search = signal('');

  protected readonly course = computed(() => this.data()?.course ?? null);
  protected readonly enrolment = computed(() => this.data()?.enrolment ?? null);
  protected readonly modules = computed<ModuleNode[]>(() => this.data()?.modules ?? []);

  /** Desktop pane search: filter lessons by title; drop modules with no matches. */
  protected readonly filteredModules = computed<ModuleNode[]>(() => {
    const q = this.search().trim().toLowerCase();
    if (!q) return this.modules();
    return this.modules()
      .map((m) => ({ ...m, lessons: m.lessons.filter((l) => l.title.toLowerCase().includes(q)) }))
      .filter((m) => m.lessons.length > 0);
  });

  protected onSearch(e: Event): void {
    this.search.set((e.target as HTMLInputElement).value);
  }

  protected readonly allLessons = computed<LessonNode[]>(() =>
    this.modules().flatMap((m) => m.lessons),
  );
  protected readonly totalLessons = computed(() => this.allLessons().length);
  protected readonly completedLessons = computed(
    () => this.allLessons().filter((l) => l.status === 'completed').length,
  );
  /** LF59: progress counts required lessons, like the percent. */
  protected readonly progress = computed(() => requiredProgress(this.allLessons()));
  protected readonly progressText = computed(() => {
    const p = this.progress();
    return lessonProgressText(p.done, p.required, p.hasOptional);
  });
  protected readonly progressPercent = computed(() => this.enrolment()?.progress_percent ?? 0);

  /**
   * The lesson for the resume CTA. LF80: the API's resume lesson (the last one opened while
   * it is not done, else the next open one), not simply the last lesson opened.
   */
  protected readonly current = computed<CurrentLessonRef | null>(() => {
    const e = this.enrolment();
    const id = e?.resume_lesson_id ?? e?.current_lesson_id;
    const mods = this.modules();
    for (const m of mods) {
      const idx = m.lessons.findIndex((l) => l.id === id);
      if (idx >= 0) {
        const l = m.lessons[idx];
        return {
          lessonId: l.id,
          lessonTitle: l.title,
          moduleTitle: m.title,
          modulePosition: m.position,
          indexInModule: idx,
          moduleLessonCount: m.lessons.length,
        };
      }
    }
    // Fallback: first non-completed unlocked lesson.
    for (const m of mods) {
      const idx = m.lessons.findIndex((l) => l.status !== 'completed' && !l.locked);
      if (idx >= 0) {
        const l = m.lessons[idx];
        return { lessonId: l.id, lessonTitle: l.title, moduleTitle: m.title, modulePosition: m.position, indexInModule: idx, moduleLessonCount: m.lessons.length };
      }
    }
    return null;
  });

  protected readonly resumeLink = computed(() => {
    const c = this.current();
    return c ? ['/courses', this.enrolmentId(), 'lessons', c.lessonId] : ['/courses', this.enrolmentId()];
  });

  /** ITEM #7: first-visit — enrolment has no current lesson (never started). */
  protected readonly notStarted = computed(() => !this.enrolment()?.current_lesson_id);

  /** LF80 (user A): the lesson list marks the same lesson as the resume panel; none before the first visit. */
  protected readonly treeLessonId = computed(() => {
    const e = this.enrolment();
    return this.notStarted() ? null : (e?.resume_lesson_id ?? e?.current_lesson_id ?? null);
  });

  /** ITEM #8: enrolment lifecycle status drives the read-only / review banners. */
  protected readonly status = computed<EnrolmentStatus | null>(() => this.enrolment()?.status ?? null);
  /** Cancelled or expired ⇒ read-only "Access ended" mode. */
  protected readonly accessEnded = computed(() => {
    const s = this.status();
    return s === 'cancelled' || s === 'expired';
  });

  /** SEC69: the banner's second sentence follows the course's "After access ends" setting (wording agreed 2026-11-26). */
  protected readonly endedNote = computed(() => {
    switch (this.course()?.closed_access ?? 'completed_only') {
      case 'all':
        return 'All lessons stay available to review, but progress is now read-only.';
      case 'none':
        return 'Its lessons can no longer be opened.';
      default:
        return 'Completed lessons stay available to review, but progress is now read-only.';
    }
  });

  /** OP208 (wording agreed 2026-12-06): the phone bar's top line follows the "After access ends" setting. */
  protected readonly endedBarLine = computed(() => {
    switch (this.course()?.closed_access ?? 'completed_only') {
      case 'all':
        return 'All lessons open, read-only';
      case 'none':
        return 'Lessons closed';
      default:
        return 'Completed lessons open';
    }
  });

  /**
   * The phone due tile (wording agreed 2026-12-06). OP208: an ended course shows "—" with "Due date"
   * (no countdown). OP211: overdue shows the days with "Overdue", never a minus sign.
   */
  protected readonly dueTile = computed<{ value: string; label: string; tone: 'amber' | 'overdue' | 'plain' | 'met' }>(() => {
    if (this.accessEnded()) return { value: '—', label: 'Due date', tone: 'plain' };
    // OP225: a completed course says how it went: "On time" / "Late", with its due date.
    const done = this.completedDue();
    if (done) return { value: done.value, label: `Due ${this.shortDate(this.enrolment()!.due_date!)}`, tone: done.tone };
    const d = this.dueDays();
    if (d == null) return { value: '—', label: 'Due in', tone: 'amber' };
    if (d < 0) return { value: `${Math.abs(d)}d`, label: 'Overdue', tone: 'overdue' };
    return { value: `${d}d`, label: 'Due in', tone: 'amber' };
  });

  /** ITEM #8: review CTA target — the first non-locked lesson (fallback: overview). */
  protected readonly reviewLink = computed<string[]>(() => {
    for (const m of this.modules()) {
      const l = m.lessons.find((x) => !x.locked);
      if (l) return ['/courses', this.enrolmentId(), 'lessons', l.id];
    }
    return ['/courses', this.enrolmentId()];
  });

  /** OP225: on time or late for a completed course with a due date (null otherwise). */
  protected readonly completedDue = computed(() => {
    const e = this.enrolment();
    return e ? completedDue(e) : null;
  });

  private shortDate(iso: string): string {
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  protected readonly dueDays = computed(() => {
    const due = this.enrolment()?.due_date;
    if (!due) return null;
    const ms = new Date(due).getTime() - Date.now();
    return Math.ceil(ms / 86_400_000);
  });

  constructor() {
    void this.load();
    // After render, measure the clamped About text; overflow ⇒ show Read more/Show less.
    // Only meaningful while collapsed (clamp active); keep the value while expanded.
    afterRenderEffect(() => {
      const el = this.aboutEl()?.nativeElement;
      this.course(); // re-measure when the course/description changes
      if (!el) { this.aboutOverflow.set(false); return; }
      if (!this.aboutExpanded()) this.aboutOverflow.set(el.scrollHeight - el.clientHeight > 1);
    });
    // Same overflow measurement for the desktop full_description block.
    afterRenderEffect(() => {
      const el = this.fullDescEl()?.nativeElement;
      this.course();
      if (!el) { this.fullDescOverflow.set(false); return; }
      if (!this.fullDescExpanded()) this.fullDescOverflow.set(el.scrollHeight - el.clientHeight > 1);
    });
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    this.gone.set(false);
    try {
      const res = await this.api.getCourse(this.enrolmentId());
      this.data.set(res);
      void this.loadCertificate(res.course.id);
    } catch (e) {
      // OP209: 404 = the course is gone for good; anything else may pass, so it keeps Try again.
      if ((e as HttpErrorResponse)?.status === 404) this.gone.set(true);
      else this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  /** Best-effort: surface this course's issued certificate above the resume CTA.
   *  Failures (certs disabled / none issued) are non-fatal — the card just stays hidden. */
  private async loadCertificate(courseId: string): Promise<void> {
    try {
      const res = await this.api.getCertificates({ course_id: courseId, limit: 1 });
      this.certificate.set(res.data.find((c) => c.course_id === courseId) ?? null);
    } catch {
      this.certificate.set(null);
    }
  }

  // ---- cover images ---------------------------------------------------------
  /** Course ids whose cover image failed to load → fall back to the gradient tile. */
  protected readonly coverFailed = signal<ReadonlySet<string>>(new Set<string>());

  /** LF50: square thumbnails that failed to load (by course id); the tile then uses the cover. */
  protected readonly thumbFailed = signal<ReadonlySet<string>>(new Set<string>());
  /**
   * LF50 (user 2026-11-09, 1a): what a small square tile shows: the course's square thumbnail,
   * else its cover (cut to a square), else nothing (the gradient with initials).
   */
  protected squareSrc(course: { id: string; cover_image_url: string | null; thumbnail_url?: string | null }): string | null {
    if (course.thumbnail_url && !this.thumbFailed().has(course.id)) return course.thumbnail_url;
    return this.coverOk(course) ? course.cover_image_url : null;
  }
  /** (error) on a square tile: a broken thumbnail falls back to the cover, a broken cover to the gradient. */
  protected onSquareError(course: { id: string; thumbnail_url?: string | null }, src: string): void {
    if (course.thumbnail_url && src === course.thumbnail_url) {
      this.thumbFailed.update((s) => (s.has(course.id) ? s : new Set(s).add(course.id)));
    } else {
      this.onCoverError(course.id);
    }
  }
  /** Show the cover photo only when a URL exists and hasn't previously failed. */
  protected coverOk(course: { id: string; cover_image_url: string | null }): boolean {
    return !!course.cover_image_url && !this.coverFailed().has(course.id);
  }
  /** (error) handler: record the failed course id so the gradient + initials show. */
  protected onCoverError(id: string): void {
    this.coverFailed.update((s) => {
      if (s.has(id)) return s;
      const next = new Set(s);
      next.add(id);
      return next;
    });
  }

  // ---- helpers --------------------------------------------------------------
  protected gradient(id: string): number {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return h % 6;
  }
  protected initials(title: string): string {
    const w = title.trim().split(/\s+/).filter(Boolean);
    return ((w[0]?.[0] ?? '') + (w.length > 1 ? (w[w.length - 1]?.[0] ?? '') : (w[0]?.[1] ?? ''))).toUpperCase() || '?';
  }
  /** Pluralize counts: "1 module" / "N modules", "1 lesson" / "N lessons". */
  protected moduleLabel(n: number): string {
    return `${n} ${n === 1 ? 'module' : 'modules'}`;
  }
  /** LF59: a module's progress, with "required" when the module also has optional lessons. */
  protected moduleProgressText(m: ModuleNode): string {
    return lessonProgressText(m.lessons_completed, m.total_required_lessons, m.lessons.length > m.total_required_lessons);
  }
  protected lessonLabel(n: number): string {
    return `${n} ${n === 1 ? 'lesson' : 'lessons'}`;
  }
  protected dripLabel(d: DripMode): string {
    switch (d) {
      case 'free': return 'Free';
      case 'sequential_lesson': return 'Sequential';
      case 'sequential_module': return 'By module';
      case 'scheduled': return 'Scheduled';
      case 'scheduled_and_sequential': return 'Scheduled + seq.';
    }
  }
  protected dueLabel(): string {
    // OP208: an ended course never counts down its due date.
    if (this.accessEnded()) return 'Access ended';
    const done = this.completedDue(); // OP225: no countdown once completed
    if (done) return done.sub;
    const d = this.dueDays();
    if (d == null) return 'No due date';
    // Plain words on its own line under the date (was "60d left" squeezed after it).
    if (d < 0) return `${Math.abs(d)} day${Math.abs(d) === 1 ? '' : 's'} overdue`;
    if (d === 0) return 'Due today';
    return `${d} day${d === 1 ? '' : 's'} left`;
  }
  /** OP207: a locked module card's line from the real reason (wording agreed 2026-12-06). */
  protected moduleLockLine(m: ModuleNode): string {
    return moduleLockText(m, this.accessEnded());
  }
  protected moduleLocked(m: ModuleNode): boolean {
    return m.lessons.length > 0 && m.lessons.every((l) => l.locked);
  }
  /** ITEM #6: route to a module's first non-locked lesson (null ⇒ fully locked / inert). */
  protected moduleLink(m: ModuleNode): string[] | null {
    const l = m.lessons.find((x) => !x.locked);
    return l ? ['/courses', this.enrolmentId(), 'lessons', l.id] : null;
  }
  protected ringDash(pct: number): number {
    // circumference for r=20 → 125.66; offset for the small continue ring
    return 125.66 * (1 - Math.min(pct, 100) / 100);
  }
  protected toggleAbout(): void {
    this.aboutExpanded.update((v) => !v);
  }
}
