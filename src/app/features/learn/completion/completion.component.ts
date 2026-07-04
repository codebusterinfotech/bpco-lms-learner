// src/app/features/learn/completion/completion.component.ts
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { CurriculumTreeComponent } from '../course/curriculum-tree.component';
import { LearnerApiClient } from '../data/learner-api.client';
import type { CompletionSummaryResponse, CourseDetailResponse, ModuleNode } from '../models/learner.models';
import { SkeletonComponent } from '../shared/components/skeleton.component';
import { formatDurationMinutes } from '../tokens/content-types';

/**
 * Course completion celebration (L14 desktop / M14 mobile). Fetches the
 * completion summary + course (for the curriculum pane). Immersive, like the
 * lesson runtime. In M4 the certificate endpoint 501s, so the certificate card
 * honours `certificate.available` — a "coming soon" state until M6 turns it on.
 */
@Component({
  selector: 'app-completion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NgTemplateOutlet, RouterLink, SkeletonComponent, CurriculumTreeComponent],
  templateUrl: './completion.component.html',
  styleUrl: './completion.component.scss',
})
export class CompletionComponent {
  private readonly api = inject(LearnerApiClient);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);

  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly enrolmentId = computed(() => this.params().get('enrolmentId') ?? '');

  protected readonly summary = signal<CompletionSummaryResponse | null>(null);
  protected readonly course = signal<CourseDetailResponse | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly isMobile = signal(false);

  protected readonly modules = computed<ModuleNode[]>(() => this.course()?.modules ?? []);
  protected readonly totalLessons = computed(() => this.modules().reduce((n, m) => n + m.lessons.length, 0));
  protected readonly courseDurationLabel = computed(() =>
    formatDurationMinutes(this.course()?.course.duration_estimate_minutes ?? 0),
  );

  protected readonly firstName = computed(() => this.auth.currentUser()?.name?.trim().split(/\s+/)[0] ?? 'there');
  protected readonly fullName = computed(() => this.auth.currentUser()?.name ?? '');
  protected readonly issuer = computed(() => this.auth.me()?.tenant?.name ?? this.auth.currentUser()?.subdomain ?? 'your organisation');

  protected readonly courseTitle = computed(() => this.summary()?.enrolment.course_title ?? this.course()?.course.title ?? '');
  protected readonly finalScore = computed(() => this.summary()?.stats.final_quiz?.best_score_percent ?? null);
  protected readonly certAvailable = computed(() => this.summary()?.certificate.available ?? false);
  protected readonly certUrl = computed(() => this.api.certificateUrl(this.enrolmentId()));

  constructor() {
    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(max-width: 767px)');
      this.isMobile.set(mq.matches);
      mq.addEventListener('change', (e) => this.isMobile.set(e.matches));
    }
    effect(() => {
      const eid = this.enrolmentId();
      if (eid) void this.load(eid);
    });
  }

  private async load(eid: string): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      const [summary, course] = await Promise.all([
        this.api.getCompletionSummary(eid),
        this.api.getCourse(eid).catch(() => null),
      ]);
      this.summary.set(summary);
      this.course.set(course);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}
