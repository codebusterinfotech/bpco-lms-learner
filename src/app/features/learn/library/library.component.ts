// src/app/features/learn/library/library.component.ts
import { lessonProgressText } from '../shared/lesson-progress-text';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { differenceInCalendarDays } from 'date-fns';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../../core/auth/auth.service';
import { LearnerApiClient } from '../data/learner-api.client';
import type {
  ContinueLearningItem,
  DueSoonItem,
  LearnerHomeResponse,
  MyCoursesItem,
} from '../models/learner.models';
import { ContentPillComponent } from '../shared/components/content-pill.component';
import { SkeletonComponent } from '../shared/components/skeleton.component';
import { DurationPipe } from '../shared/pipes/duration.pipe';
import { RelativeTimePipe } from '../shared/pipes/relative-time.pipe';
import { MetaLinePipe } from '../shared/pipes/meta-line.pipe';
import * as hv from './home-view';

/** Mobile alert-chip filter buckets (M01); null = no filter. */
type LibFilter = 'overdue' | 'due_week' | 'in_progress' | 'completed';

/**
 * My Learning home (L01 / M01). Renders inside the app shell. One `/learner/home`
 * call powers the four collections (continue-learning, due-soon, recently-
 * enrolled, completed); `/learner/my-courses` backs the stat counts. Desktop
 * shows a 4-stat row + 3-up grids; mobile promotes the top continue-learning
 * item to a hero + horizontal carousels (responsive CSS).
 *
 * NOTE (deferred): the mockup's weekly-minutes chart and learning streak have no
 * endpoint, so they are not shown. LF21: the "Time spent" card shows the real
 * tracked lesson time from `/learner/home` (time_spent_seconds).
 */
@Component({
  selector: 'app-library',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MetaLinePipe, DatePipe, RouterLink, ContentPillComponent, SkeletonComponent, DurationPipe, RelativeTimePipe],
  templateUrl: './library.component.html',
  styleUrl: './library.component.scss',
})
export class LibraryComponent {
  private readonly api = inject(LearnerApiClient);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(MessageService);

  protected readonly home = signal<LearnerHomeResponse | null>(null);
  protected readonly myCourses = signal<MyCoursesItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);

  protected readonly firstName = computed(
    () => this.auth.currentUser()?.name?.trim().split(/\s+/)[0] ?? 'there',
  );
  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });

  /** enrolment_id → my-courses item, to enrich home cards (category, exact lesson counts). */
  private readonly mcMap = computed(
    () => new Map(this.myCourses().map((c) => [c.enrolment_id, c])),
  );
  protected mc(enrolmentId: string): MyCoursesItem | undefined {
    return this.mcMap().get(enrolmentId);
  }
  /** LF59: "1 of 4 required lessons" on a continue-learning card, from the API's real counts. */
  protected progressText(c: ContinueLearningItem): string {
    const m = this.mc(c.enrolment_id);
    const done = c.lessons_completed_count ?? m?.lessons_completed_count ?? 0;
    const required = c.total_required_lessons ?? m?.total_required_lessons ?? c.course.lesson_count;
    return lessonProgressText(done, required, c.course.lesson_count > required);
  }

  protected readonly continueLearning = computed(() => this.home()?.continue_learning ?? []);
  protected readonly dueSoon = computed(() => this.home()?.due_soon ?? []);
  protected readonly notStarted = computed(() => hv.notStartedOf(this.home()));
  protected readonly completed = computed(() => this.home()?.completed ?? []);

  // ---- LF49: "Your next step" and lists that never repeat a course ---------------
  protected readonly hv = hv;
  /** The one course to open first (overdue, nearest due, last opened, newest not started). */
  protected readonly next = computed(() => hv.pickNextStep(this.home()));
  /** Due and overdue, without the next-step course. */
  protected readonly dueList = computed(() => hv.without(this.dueSoon(), this.next()?.enrolmentId));
  /** Continue learning, without the next-step course and anything already under deadlines. */
  protected readonly continueList = computed(() =>
    hv.without(this.continueLearning(), this.next()?.enrolmentId, ...this.dueList().map((d) => d.enrolment_id)),
  );
  /** Not started yet, without the next-step course and anything already under deadlines. */
  protected readonly notStartedList = computed(() =>
    hv.without(this.notStarted(), this.next()?.enrolmentId, ...this.dueList().map((d) => d.enrolment_id)),
  );
  protected readonly line = computed(() =>
    hv.headerLine({
      overdue: this.overdueCount(),
      dueWeek: this.dueSoon().filter((d) => !d.is_overdue && d.days_until_due <= 7).length,
      inProgress: this.continueLearning().length,
      notStarted: this.notStarted().length,
      active: this.activeCount(),
      completed: this.completedCount(),
    }),
  );
  /** Everything finished and nothing open: a calm "all done" box instead of a next step. */
  protected readonly allDone = computed(() => !this.next() && this.completed().length > 0);

  // ---- Stat cards (derived; see class note) ---------------------------------
  protected readonly activeCount = computed(
    () => this.myCourses().filter((c) => c.status === 'active').length,
  );
  protected readonly completedCount = computed(
    () => this.myCourses().filter((c) => c.status === 'completed').length,
  );
  /** OP210 (user 2026-12-05): the Completed tile also counts an earlier completion hidden after a re-enrol. */
  protected readonly completedTileCount = computed(() => hv.completedTileCount(this.home(), this.completedCount()));
  /** OP248: the phone line with the same count as the desktop Completed tile. */
  protected readonly completedLine = computed(() => hv.completedLine(this.completedTileCount()));
  /** OP231: "Started" for an opened course at 0%. */
  protected readonly dueRowLabel = hv.dueRowLabel;
  protected readonly dueRowButton = hv.dueRowButton;
  protected readonly dueThisWeekCount = computed(
    () => this.dueSoon().filter((d) => d.days_until_due <= 7).length,
  );
  protected readonly overdueCount = computed(() => this.dueSoon().filter((d) => d.is_overdue).length);
  /** Deferred proxy: hours of completed content (no real time-tracking endpoint). */
  /** LF21: real tracked lesson time, as "3h 20m", "45m" or "0m". */
  protected readonly timeSpentLabel = computed(() => {
    const minutes = Math.floor((this.home()?.time_spent_seconds ?? 0) / 60);
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  });

  // ---- LF49 review (user 2026-11-14): My progress ring, activity chart, course bars, quiz results ----
  /** Same answer as the sidebar (one shared call): Certificates is of use to this learner. */
  protected readonly showCertificates = signal(false);
  protected readonly overallPct = computed(() => hv.overallPercent(this.home()?.progress, this.home()?.progress?.active_courses === 0 && hv.allFinished(this.myCourses())));
  protected readonly lessonsLine = computed(() => {
    const p = this.home()?.progress;
    return p && p.lessons_total > 0 ? `${p.lessons_done} of ${p.lessons_total} lessons done` : 'No lessons to do right now';
  });
  protected readonly weeks = computed(() => this.home()?.weekly_lessons ?? []);
  private readonly weekMax = computed(() => Math.max(0, ...this.weeks().map((w) => w.lessons)));
  protected readonly bars = computed(() =>
    this.weeks().map((w, i, all) => ({
      label: hv.shortWeek(w.week_start), lessons: w.lessons, height: hv.barHeight(w.lessons, this.weekMax()), current: i === all.length - 1,
    })),
  );
  protected readonly thisWeekLessons = computed(() => this.weeks().at(-1)?.lessons ?? 0);
  protected readonly streak = computed(() => hv.streakWeeks(this.weeks()));
  protected readonly hasActivity = computed(() => this.weekMax() > 0);
  protected readonly courseBars = computed(() => this.home()?.course_progress ?? []);
  protected readonly quiz = computed(() => this.home()?.quiz_results ?? null);
  /** The new row shows only with an API that sends it (older API: page as before). */
  protected readonly hasInsights = computed(() => !!this.home()?.weekly_lessons);

  protected readonly isEmpty = computed(
    () =>
      !this.loading() &&
      this.continueLearning().length === 0 &&
      this.dueSoon().length === 0 &&
      this.notStarted().length === 0 &&
      this.completed().length === 0,
  );

  // ---- Mobile alert-chip filters (M01) --------------------------------------
  /**
   * Active alert-chip filter; null = show every section. Mobile-only: the chip
   * strip is `display:none` on desktop, so no chip is clickable there and this
   * stays null — the desktop layout is unaffected.
   */
  protected readonly filter = signal<LibFilter | null>(null);
  /** Tap a chip to filter to its bucket; tapping the active chip clears it. */
  protected toggleFilter(f: LibFilter): void {
    this.filter.update((cur) => (cur === f ? null : f));
  }
  /** Due-soon rows narrowed to the active chip bucket (overdue / due-this-week). */
  protected readonly visibleDueSoon = computed(() => {
    const f = this.filter();
    const list = this.dueList();
    if (f === 'overdue') return list.filter((d) => d.is_overdue);
    if (f === 'due_week') return list.filter((d) => d.days_until_due <= 7);
    return list;
  });
  /** A section shows when no chip filter is active, or the filter targets it. */
  protected sectionVisible(section: 'in_progress' | 'due' | 'enrolled' | 'completed'): boolean {
    const f = this.filter();
    if (f === null) return true;
    switch (section) {
      case 'in_progress':
        return f === 'in_progress';
      case 'due':
        return f === 'overdue' || f === 'due_week';
      case 'completed':
        return f === 'completed';
      case 'enrolled':
        return false;
    }
  }

  /** Skeleton placeholder rows. */
  protected readonly skeletons = [0, 1, 2];
  protected readonly skeletons4 = [0, 1, 2, 3];

  /** "8 lessons" on a next-step card for a course not started yet. */
  protected lessonsLabel(n: number): string {
    return `${n} ${n === 1 ? 'lesson' : 'lessons'}`;
  }
  /** Progress ring on the next-step card (r = 36, circumference 226.19). */
  protected ringOffset(progress: number): number {
    return 226.19 * (1 - Math.min(100, Math.max(0, progress)) / 100);
  }
  /** "Due 27 Nov" or "No due date" on a Not started card. */
  protected dueText(iso: string | null): string {
    return iso ? `Due ${new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : 'No due date';
  }

  constructor() {
    void this.load();
    // One-time welcome toast after accept-invite auto-login (read-then-clear).
    const welcome = sessionStorage.getItem('welcomeToast');
    if (welcome) {
      sessionStorage.removeItem('welcomeToast');
      this.toast.add({ severity: 'success', summary: welcome, life: 5000 });
    }
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    this.filter.set(null);
    try {
      void this.api.getNav().then((n) => this.showCertificates.set(n.show_certificates));
      const [home, mc] = await Promise.all([this.api.getHome(), this.api.getMyCourses()]);
      this.home.set(home);
      this.myCourses.set(mc.data);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  // ---- Cover images ---------------------------------------------------------
  /**
   * Course ids whose cover image failed to load; keyed by course id so a broken
   * URL falls back to the branded gradient (L01: cover photo when present, else
   * gradient). A new Set is emitted on each failure to trigger signal reactivity.
   */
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
  /** (error) handler: record the failed course id so the gradient shows instead. */
  protected onCoverError(id: string): void {
    this.coverFailed.update((s) => {
      if (s.has(id)) return s;
      const next = new Set(s);
      next.add(id);
      return next;
    });
  }

  // ---- Template helpers -----------------------------------------------------
  /** Stable 0–5 gradient index from a course id (mockup's colourful headers). */
  protected gradient(id: string): number {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return h % 6;
  }

  protected initials(title: string): string {
    const words = title.trim().split(/\s+/).filter(Boolean);
    const a = words[0]?.[0] ?? '';
    const b = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : (words[0]?.[1] ?? '');
    return (a + b).toUpperCase() || '?';
  }

  /** "Due in 13 days" / "Due tomorrow" / "3 days overdue" / "Due today". */
  private relativeDueLabel(daysUntilDue: number, isOverdue: boolean): string {
    if (isOverdue) {
      const n = Math.abs(daysUntilDue);
      return `${n} ${n === 1 ? 'day' : 'days'} overdue`;
    }
    if (daysUntilDue === 0) return 'Due today';
    if (daysUntilDue === 1) return 'Due tomorrow';
    return `Due in ${daysUntilDue} days`;
  }

  /** Due-soon chip label (server provides days_until_due + is_overdue). */
  protected dueLabel(d: DueSoonItem): string {
    return this.relativeDueLabel(d.days_until_due, d.is_overdue);
  }

  /**
   * Hero due label from a raw date — continue-learning items carry only
   * `due_date`, not `days_until_due`, so we derive the calendar-day delta and
   * reuse the same phrasing as the due-soon chips.
   */
  protected heroDueLabel(iso: string): string {
    const n = differenceInCalendarDays(new Date(iso), new Date());
    return this.relativeDueLabel(n, n < 0);
  }

  /**
   * Mobile mini-card due-chip urgency (amber when due within a week or overdue).
   * Continue-learning items carry only `due_date`, so we derive the calendar-day
   * delta here — same basis as `heroDueLabel` — rather than a `days_until_due`.
   */
  protected miniDueSoon(iso: string): boolean {
    return differenceInCalendarDays(new Date(iso), new Date()) <= 7;
  }

  protected dueTone(d: DueSoonItem): 'overdue' | 'soon' | 'later' {
    if (d.is_overdue) return 'overdue';
    return d.days_until_due <= 7 ? 'soon' : 'later';
  }

  /**
   * Desktop continue-learning footer urgency, derived from the raw `due_date`
   * (continue-learning items carry no `days_until_due`). Same calendar-day basis
   * as `heroDueLabel` / `miniDueSoon`; mirrors `dueTone` for the due-soon chips.
   */
  protected clDueTone(iso: string): 'overdue' | 'soon' | 'later' {
    const n = differenceInCalendarDays(new Date(iso), new Date());
    if (n < 0) return 'overdue';
    return n <= 7 ? 'soon' : 'later';
  }
}
