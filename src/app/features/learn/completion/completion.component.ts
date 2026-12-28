// src/app/features/learn/completion/completion.component.ts
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { MOCK_CERTIFICATE_PREVIEW } from '../certificates/cert-preview.component';
import { CurriculumTreeComponent } from '../course/curriculum-tree.component';
import { LearnerApiClient } from '../data/learner-api.client';
import type { CertificateListItem, CompletionSummaryResponse, CourseDetailResponse, ModuleNode } from '../models/learner.models';
import { SkeletonComponent } from '../shared/components/skeleton.component';
import { formatDurationMinutes } from '../tokens/content-types';
import { MetaLinePipe } from '../shared/pipes/meta-line.pipe';
import { completionTimeText } from '../shared/completion-time';

/**
 * Course completion celebration (L14 desktop / M14 mobile). Fetches the
 * completion summary + course (for the curriculum pane). Immersive, like the
 * lesson runtime. M6 turns the certificate on: when `certificate.available`,
 * we fetch the issued cert for this course and light up a working "Download
 * PDF" button (a single fetch stands in for the packet's SSE/poll — the button
 * shows a "Preparing" state until it resolves, then enables). The
 * `available === false` path keeps the M4 "coming soon" note as a defensive
 * fallback.
 */
@Component({
  selector: 'app-completion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MetaLinePipe, DatePipe, NgTemplateOutlet, RouterLink, SkeletonComponent, CurriculumTreeComponent],
  templateUrl: './completion.component.html',
  styleUrl: './completion.component.scss',
})
export class CompletionComponent {
  private readonly api = inject(LearnerApiClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly enrolmentId = computed(() => this.params().get('enrolmentId') ?? '');

  protected readonly summary = signal<CompletionSummaryResponse | null>(null);
  protected readonly course = signal<CourseDetailResponse | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  protected readonly isMobile = signal(false);

  /** The issued certificate for this course (M6). Null while the single
   *  stand-in "poll" is in flight — the Download button shows its Preparing
   *  state until this resolves. */
  protected readonly issuedCert = signal<CertificateListItem | null>(null);
  /** True while the single issued-cert lookup is in flight (drives Preparing). */
  protected readonly certLoading = signal(false);
  /** True ~30s after the cert lookup started without resolving — surfaces the
   *  "taking longer than expected" helper + a retry (M6-UI-LNR-149/150/152). */
  protected readonly certDelayed = signal(false);
  private delayTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly destroyRef = inject(DestroyRef);

  protected readonly modules = computed<ModuleNode[]>(() => this.course()?.modules ?? []);
  protected readonly totalLessons = computed(() => this.modules().reduce((n, m) => n + m.lessons.length, 0));
  protected readonly courseDurationLabel = computed(() =>
    formatDurationMinutes(this.course()?.course.duration_estimate_minutes ?? 0),
  );

  protected readonly firstName = computed(() => this.auth.currentUser()?.name?.trim().split(/\s+/)[0] ?? 'there');
  protected readonly fullName = computed(() => this.auth.currentUser()?.name ?? '');
  protected readonly issuer = computed(() => this.auth.me()?.tenant?.name ?? this.auth.currentUser()?.subdomain ?? 'your organisation');

  /** OP202: "Under 1 min", "45 min", "2 h 15 min", or whole days (never "1d" for a same-day course). */
  protected readonly timeText = computed(() => {
    const e = this.summary()?.enrolment;
    return e?.completed_at ? completionTimeText(e.enrolled_at, e.completed_at) : '';
  });

  protected readonly courseTitle = computed(() => this.summary()?.enrolment.course_title ?? this.course()?.course.title ?? '');
  protected readonly finalScore = computed(() => this.summary()?.stats.final_quiz?.best_score_percent ?? null);
  /** LF6: none = this course gives no certificate (no card); preparing = being prepared
   *  (waiting for a signatory or retried after an error; no reason shown); issued.
   *  SW33 (client copy): always none, so the page shows no certificate. */
  protected readonly certState = computed(() =>
    environment.completionHideCertificate ? 'none' : (this.summary()?.certificate.state ?? 'none'),
  );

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
    this.destroyRef.onDestroy(() => {
      if (this.delayTimer) clearTimeout(this.delayTimer);
    });
  }

  private async load(eid: string): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    this.issuedCert.set(null);
    try {
      const [summary, course] = await Promise.all([
        this.api.getCompletionSummary(eid),
        this.api.getCourse(eid).catch(() => null),
      ]);
      this.summary.set(summary);
      this.course.set(course);
      // M6: always resolve the issued cert for this completed course. The
      // /certificates endpoint is the source of truth — the live completion
      // summary can report certificate.available:false even after the cert is
      // issued, so gating the lookup on that flag would show a real, downloadable
      // certificate as "coming soon". Fire-and-forget; the card carries its own state.
      // SW33 (client copy): not asked for, so nothing of it shows.
      if (!environment.completionHideCertificate) void this.loadCertificate(summary.enrolment.course_id);
    } catch (e) {
      // A course that isn't actually complete (a raced navigation into /complete)
      // returns 409 not_completed — send the learner back to the course shell
      // rather than showing a dead-end error screen (api-spec §9).
      if ((e as HttpErrorResponse)?.error?.code === 'not_completed') {
        void this.router.navigate(['/courses', eid]);
        return;
      }
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  /** Single fetch of the issued cert (stands in for the packet's SSE + poll —
   *  no infinite polling). Failure leaves issuedCert null → coming-soon card. */
  private async loadCertificate(courseId: string): Promise<void> {
    this.certLoading.set(true);
    this.certDelayed.set(false);
    // If the cert hasn't resolved within 30s, surface the delayed helper + retry.
    if (this.delayTimer) clearTimeout(this.delayTimer);
    this.delayTimer = setTimeout(() => {
      if (!this.issuedCert()) this.certDelayed.set(true);
    }, 30_000);
    try {
      const res = await this.api.getCertificates({
        course_id: courseId,
        status: 'active',
        sort: 'issued_at:desc',
        limit: 1,
      });
      // The live backend may not honour the course_id filter, so match explicitly;
      // fall back to the sole row only when the query genuinely narrowed to one.
      const match =
        res.data.find((c) => c.course_id === courseId) ??
        (res.data.length === 1 ? res.data[0] : null);
      this.issuedCert.set(match);
      if (match) {
        this.certDelayed.set(false);
        if (this.delayTimer) { clearTimeout(this.delayTimer); this.delayTimer = null; }
      }
    } catch {
      // Leave issuedCert null — the card falls back to its coming-soon state.
    } finally {
      this.certLoading.set(false);
    }
  }

  /** Retry the issued-cert lookup (from the delayed helper). */
  protected retryCertificate(): void {
    const cid = this.summary()?.enrolment.course_id;
    if (cid) void this.loadCertificate(cid);
  }

  /** Download PDF (M6): on live, open the backend-rendered branded PDF directly;
   *  on the mock (no PDF generator), open the mock image drawn by the API layout (OP114). */
  protected downloadPdf(): void {
    const cert = this.issuedCert();
    if (!cert) return;
    if (this.api.certificateDownloadReturnsPdf) {
      if (typeof window !== 'undefined') {
        window.open(
          this.api.certificateDownloadUrl(cert.cert_id_text),
          '_blank',
          'noopener,noreferrer',
        );
      }
      return;
    }
    if (typeof window !== 'undefined') window.open(MOCK_CERTIFICATE_PREVIEW, '_blank', 'noopener,noreferrer');
  }
}
