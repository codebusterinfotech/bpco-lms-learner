// src/app/features/learn/completion/completion.component.ts
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { openCertificate } from '../certificates/cert-certificate';
import { CurriculumTreeComponent } from '../course/curriculum-tree.component';
import { LearnerApiClient } from '../data/learner-api.client';
import type { CertificateListItem, CompletionSummaryResponse, CourseDetailResponse, ModuleNode } from '../models/learner.models';
import { SkeletonComponent } from '../shared/components/skeleton.component';
import { formatDurationMinutes } from '../tokens/content-types';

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

  /** The issued certificate for this course (M6). Null while the single
   *  stand-in "poll" is in flight — the Download button shows its Preparing
   *  state until this resolves. */
  protected readonly issuedCert = signal<CertificateListItem | null>(null);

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
    this.issuedCert.set(null);
    try {
      const [summary, course] = await Promise.all([
        this.api.getCompletionSummary(eid),
        this.api.getCourse(eid).catch(() => null),
      ]);
      this.summary.set(summary);
      this.course.set(course);
      // M6: once the cert is available, fetch the issued record so the Download
      // button can flip from Preparing → Download PDF. Fire-and-forget so the
      // celebration renders immediately; the button carries its own state.
      if (summary.certificate.available) void this.loadCertificate(summary.enrolment.course_id);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  /** Single fetch of the issued cert (stands in for the packet's SSE + poll —
   *  no infinite polling). Failure leaves the button in its Preparing state. */
  private async loadCertificate(courseId: string): Promise<void> {
    try {
      const res = await this.api.getCertificates({
        course_id: courseId,
        status: 'active',
        sort: 'issued_at:desc',
        limit: 1,
      });
      this.issuedCert.set(res.data[0] ?? null);
    } catch {
      // Leave issuedCert null — the button stays "Preparing" rather than erroring.
    }
  }

  /** Download PDF (M6): on live, open the backend-rendered branded PDF directly;
   *  on the mock (no PDF generator), open the printable client-side render. */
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
    openCertificate({
      courseTitle: this.summary()?.enrolment.course_title ?? '',
      learnerName: this.auth.currentUser()?.name ?? '',
      issuedAt: cert.issued_at,
      certIdText: cert.cert_id_text,
      signatoryName: cert.signatory_name,
      signatoryTitle: cert.signatory_title,
      tenantName: this.issuer(),
      brandColor: '',
    });
  }
}
