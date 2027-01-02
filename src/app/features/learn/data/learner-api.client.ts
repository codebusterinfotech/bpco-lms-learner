// src/app/features/learn/data/learner-api.client.ts
// -----------------------------------------------------------------------------
// Typed client for the 17 /learner/* endpoints (api-spec.md §8). Same-origin
// (apiBaseUrl = '/api/v1'), so the httpOnly session cookie is sent automatically;
// tokenInterceptor/errorInterceptor still wrap every call. Promise-based to match
// AuthService ergonomics in the signal stores.
// -----------------------------------------------------------------------------
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type {
  AttemptGetResponse,
  AttemptHistoryResponse,
  AttemptStartResponse,
  CertCountsByStatus,
  CertificateListItem,
  CertificatesListResponse,
  CertStatus,
  CompleteResponse,
  CompletionSummaryResponse,
  CourseDetailResponse,
  FlagBody,
  FlagResponse,
  LearnerHomeResponse,
  LessonFetchResponse,
  MarkCompleteBody,
  MyCoursesQuery,
  MyCoursesResponse,
  NotificationsResponse,
  PositionSaveBody,
  PositionSaveReply,
  SaveAnswersBody,
  SubmitResponse,
} from '../models/learner.models';
import type { TeamCourse, TeamMemberCourse, TeamQuery, TeamResponse } from '../models/team.models';

export interface HomeLimits {
  continue_limit?: number;
  due_soon_limit?: number;
  recently_enrolled_limit?: number;
  completed_limit?: number;
}

/**
 * The live backend emits `content_type: 'image_gallery'` where the packet spec +
 * our canonical `ContentType` use `'gallery'` (the payload key is still
 * `gallery`). Normalize at the boundary so every downstream consumer — viewers,
 * pills, engagement tokens — sees one canonical value. Add aliases here if other
 * types diverge on live.
 */
const CONTENT_TYPE_ALIASES: Record<string, string> = { image_gallery: 'gallery' };

/**
 * The CONFIRMED-LIVE certificate list shape diverges from the packet api-spec (and
 * our mock) at BOTH the envelope and the row level — verified against the first real
 * issued cert, CERT-DEMO-2026-000001:
 *   envelope: live `{ certificates, total, counts_by_status:{active,expired,revoked} }`
 *             vs canonical `{ data, counts_by_status:{...,expiring_soon} }`.
 *   row:      live `{ certificate_id_text, download_available, expires_soon,
 *             download_url_hint, preview_url_hint, ... }` vs canonical
 *             `{ cert_id_text, status:'expiring_soon', days_until_expiry, ... }`.
 * Left unnormalized, `cert.cert_id_text` is `undefined` (→ the detail link becomes
 * `/certificates/undefined`) and an expiring cert never gets the amber badge (live
 * folds "expiring soon" into status:'active' + expires_soon:true). Normalize both
 * levels at the boundary. Counts are DERIVED from the normalized rows (the library
 * fetches the whole list unfiltered) so the pills — including expiring_soon, which
 * the backend has no bucket for — always match the rendered cards.
 */
type RawCertItem = Partial<CertificateListItem> & {
  certificate_id_text?: string;
  download_available?: boolean;
  expires_soon?: boolean;
  download_url_hint?: string;
  preview_url_hint?: string;
};

function normalizeCertItem(raw: RawCertItem): CertificateListItem {
  const expiresAt = raw.expires_at ?? null;
  let status: CertStatus = raw.status ?? 'active';
  // Live has no 'expiring_soon' status — it flags an otherwise-active cert with
  // expires_soon:true. Reclassify so the badge + client filter behave per the mock.
  if (status === 'active' && raw.expires_soon) status = 'expiring_soon';
  let days = raw.days_until_expiry ?? null;
  if (days == null && expiresAt) {
    days = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000));
  }
  return {
    cert_id_text: (raw.cert_id_text ?? raw.certificate_id_text ?? '').trim(),
    course_id: raw.course_id ?? '',
    course_title: raw.course_title ?? '',
    issued_at: raw.issued_at ?? '',
    expires_at: expiresAt,
    status,
    days_until_expiry: days,
    signatory_name: raw.signatory_name ?? null,
    signatory_title: raw.signatory_title ?? null,
    verification_url: raw.verification_url ?? null,
    preview_version: raw.preview_version ?? 0,
  };
}

function normalizeCertificatesList(
  r: (Partial<CertificatesListResponse> & { certificates?: RawCertItem[] }) | null | undefined,
): CertificatesListResponse {
  const rawList: RawCertItem[] = Array.isArray(r?.data)
    ? (r!.data as RawCertItem[])
    : Array.isArray(r?.certificates)
      ? r!.certificates!
      : [];
  const data = rawList.map(normalizeCertItem);
  // Derive counts from the normalized rows (see doc comment); fall back to the
  // server buckets only when there are no rows to count.
  const counts: CertCountsByStatus = { active: 0, expiring_soon: 0, expired: 0, revoked: 0 };
  if (data.length) {
    for (const it of data) counts[it.status] += 1;
  } else {
    const c = (r?.counts_by_status ?? {}) as Partial<CertCountsByStatus>;
    counts.active = c.active ?? 0;
    counts.expiring_soon = c.expiring_soon ?? 0;
    counts.expired = c.expired ?? 0;
    counts.revoked = c.revoked ?? 0;
  }
  return { data, counts_by_status: counts };
}
function normalizeResponse(value: unknown): void {
  if (Array.isArray(value)) {
    for (const v of value) normalizeResponse(v);
    return;
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of Object.keys(obj)) {
      const v = obj[key];
      if (key === 'content_type' && typeof v === 'string' && CONTENT_TYPE_ALIASES[v]) {
        obj[key] = CONTENT_TYPE_ALIASES[v];
      } else if (key === 'progress_percent' && typeof v === 'number') {
        // Course progress is displayed as a whole number everywhere (mockups use
        // integers); the API returns fractions like 3/7 = 42.857 → show 43.
        obj[key] = Math.round(v);
      } else {
        normalizeResponse(v);
      }
    }
  }
}

@Injectable({ providedIn: 'root' })
export class LearnerApiClient {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl; // '/api/v1'

  // ---- §1 Library + home ----------------------------------------------------
  /**
   * Sidebar facts (user 2026-11-14): whether "Certificates" is of use to this learner
   * (workspace on + a certificate held or a course that gives one). Fetched once per
   * page load and shared by the shell and Home; a failure means "hide" and is retried next time.
   */
  private navPromise: Promise<{ show_certificates: boolean; show_team?: boolean }> | null = null;
  getNav(): Promise<{ show_certificates: boolean; show_team?: boolean }> {
    this.navPromise ??= firstValueFrom(this.http.get<{ show_certificates: boolean; show_team?: boolean }>(`${this.base}/learner/nav`)).catch(() => {
      this.navPromise = null;
      return { show_certificates: false };
    });
    return this.navPromise;
  }

  /** SW52: the people below the signed-in person. */
  getTeam(query?: TeamQuery): Promise<TeamResponse> {
    return firstValueFrom(this.http.get<TeamResponse>(`${this.base}/learner/team`, { params: this.toParams(query) }));
  }

  /** SW58: the courses of the people below, and those of one of them. */
  getTeamCourses(): Promise<{ items: TeamCourse[] }> {
    return firstValueFrom(this.http.get<{ items: TeamCourse[] }>(`${this.base}/learner/team/courses`));
  }
  getTeamMemberCourses(userId: string): Promise<{ items: TeamMemberCourse[] }> {
    return firstValueFrom(this.http.get<{ items: TeamMemberCourse[] }>(`${this.base}/learner/team/${userId}/courses`));
  }

  /** SW71: the report per course or per karyakar as a CSV file. */
  getTeamReport(report: 'courses' | 'people', query?: TeamQuery): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.base}/learner/team/report/${report}.csv`, { params: this.toParams(query), responseType: 'blob' }));
  }

  getHome(limits?: HomeLimits): Promise<LearnerHomeResponse> {
    return firstValueFrom(
      this.http.get<LearnerHomeResponse>(`${this.base}/learner/home`, {
        params: this.toParams(limits),
      }),
    ).then((r) => (normalizeResponse(r), r));
  }

  getMyCourses(query?: MyCoursesQuery): Promise<MyCoursesResponse> {
    return firstValueFrom(
      this.http.get<MyCoursesResponse>(`${this.base}/learner/my-courses`, {
        params: this.toParams(query),
      }),
    ).then((r) => (normalizeResponse(r), r));
  }

  // ---- §2 Course shell + lesson fetch ---------------------------------------
  getCourse(enrolmentId: string): Promise<CourseDetailResponse> {
    return firstValueFrom(
      this.http.get<CourseDetailResponse>(`${this.base}/learner/courses/${enrolmentId}`),
    ).then((r) => (normalizeResponse(r), r));
  }

  getLesson(enrolmentId: string, lessonId: string): Promise<LessonFetchResponse> {
    return firstValueFrom(
      this.http.get<LessonFetchResponse>(
        `${this.base}/learner/courses/${enrolmentId}/lessons/${lessonId}`,
      ),
    ).then((r) => (normalizeResponse(r), r));
  }

  // ---- §3 Progress mutations ------------------------------------------------
  markComplete(
    enrolmentId: string,
    lessonId: string,
    body: MarkCompleteBody,
  ): Promise<CompleteResponse> {
    return firstValueFrom(
      this.http.post<CompleteResponse>(
        `${this.base}/learner/courses/${enrolmentId}/lessons/${lessonId}/complete`,
        body,
      ),
    );
  }

  /** OP200: video and audio answer with what the server counted (PositionSaveReply). */
  savePosition(enrolmentId: string, lessonId: string, body: PositionSaveBody): Promise<PositionSaveReply | null> {
    return firstValueFrom(
      this.http.patch<PositionSaveReply | null>(this.positionUrl(enrolmentId, lessonId), body),
    );
  }

  /** Absolute URL for `navigator.sendBeacon` position flush on tab-hide (§6). */
  positionUrl(enrolmentId: string, lessonId: string): string {
    return `${this.base}/learner/courses/${enrolmentId}/lessons/${lessonId}/position`;
  }

  // ---- §4 Quiz runtime ------------------------------------------------------
  startAttempt(quizId: string): Promise<AttemptStartResponse> {
    return firstValueFrom(
      this.http.post<AttemptStartResponse>(`${this.base}/learner/quizzes/${quizId}/attempts`, {}),
    );
  }

  getAttempt(attemptId: string): Promise<AttemptGetResponse> {
    return firstValueFrom(
      this.http.get<AttemptGetResponse>(`${this.base}/learner/attempts/${attemptId}`),
    );
  }

  saveAnswers(attemptId: string, body: SaveAnswersBody): Promise<void> {
    return firstValueFrom(
      this.http.patch<void>(`${this.base}/learner/attempts/${attemptId}/answers`, body),
    );
  }

  toggleFlag(attemptId: string, body: FlagBody): Promise<FlagResponse> {
    return firstValueFrom(
      this.http.patch<FlagResponse>(`${this.base}/learner/attempts/${attemptId}/flag`, body),
    );
  }

  submitAttempt(attemptId: string, idempotencyKey?: string): Promise<SubmitResponse> {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
    return firstValueFrom(
      this.http.post<SubmitResponse>(
        `${this.base}/learner/attempts/${attemptId}/submit`,
        {},
        headers ? { headers } : {},
      ),
    );
  }

  getAttemptHistory(quizId: string): Promise<AttemptHistoryResponse> {
    return firstValueFrom(
      this.http.get<AttemptHistoryResponse>(`${this.base}/learner/quizzes/${quizId}/attempts`),
    );
  }

  // ---- §5 Course completion + certificate -----------------------------------
  getCompletionSummary(enrolmentId: string): Promise<CompletionSummaryResponse> {
    return firstValueFrom(
      this.http.get<CompletionSummaryResponse>(
        `${this.base}/learner/enrolments/${enrolmentId}/completion-summary`,
      ),
    );
  }

  /** 501 in M4 (certs ship M6); 302 → signed URL later. */
  certificateUrl(enrolmentId: string): string {
    return `${this.base}/learner/enrolments/${enrolmentId}/certificate.pdf`;
  }

  // ---- §6 Notifications -----------------------------------------------------
  getNotifications(params?: {
    unread_only?: boolean;
    since?: string;
    page?: number;
  }): Promise<NotificationsResponse> {
    return firstValueFrom(
      this.http.get<NotificationsResponse>(`${this.base}/learner/notifications`, {
        params: this.toParams(params),
      }),
    );
  }

  markNotificationRead(id: string): Promise<unknown> {
    return firstValueFrom(
      this.http.patch(`${this.base}/learner/notifications/${id}/read`, {}),
    );
  }

  markAllNotificationsRead(): Promise<{ marked_read_count: number; unread_count: number }> {
    return firstValueFrom(
      this.http.post<{ marked_read_count: number; unread_count: number }>(
        `${this.base}/learner/notifications/mark-all-read`,
        {},
      ),
    );
  }

  notificationStreamUrl(): string {
    return `${this.base}/learner/notifications/stream`;
  }

  // ---- §7 Certificates (Module 6) -------------------------------------------
  getCertificates(query?: {
    status?: string;
    course_id?: string;
    sort?: string;
    limit?: number;
  }): Promise<CertificatesListResponse> {
    return firstValueFrom(
      this.http.get<Partial<CertificatesListResponse> & { certificates?: CertificateListItem[] }>(
        `${this.base}/learner/certificates`,
        { params: this.toParams(query) },
      ),
    ).then((r) => normalizeCertificatesList(r));
  }

  /** True when GET .../download serves a ready-made `application/pdf` (the LIVE
   *  backend — confirmed: 200 application/pdf, A4 landscape). The mock has no PDF
   *  generator, so it returns readiness JSON and callers open the mock preview image
   *  (MOCK_CERTIFICATE_PREVIEW) instead. Callers branch on this to pick the path. */
  readonly certificateDownloadReturnsPdf = !environment.enableMockApi;

  /** Same-origin URL of the certificate PDF. On live, opening this in a new tab
   *  shows the real branded PDF (the session cookie rides along). */
  certificateDownloadUrl(certIdText: string): string {
    return `${this.base}/learner/certificates/${encodeURIComponent(certIdText)}/download`;
  }

  /** MOCK-ONLY readiness check (the mock returns 200 { ready, certificate }); the
   *  client then renders the certificate inline + opens a printable version. On
   *  live the PDF is served directly — use certificateDownloadUrl instead. Throws
   *  on 410 revoked / 404 missing. */
  downloadCertificate(certIdText: string): Promise<{ ready: boolean; certificate: CertificateListItem }> {
    return firstValueFrom(
      this.http.get<{ ready: boolean; certificate: CertificateListItem }>(
        this.certificateDownloadUrl(certIdText),
      ),
    );
  }

  /**
   * OP114: the certificate image is drawn ONLY by the API (same layout as the PDF and
   * the public verify page). 200 = PNG; 202 = still being drawn (retry after
   * `retryMs`); 410 = revoked (thrown as HttpErrorResponse, like other errors).
   * `version` busts the 1-day browser cache after a re-issue.
   */
  async getCertificatePreview(certIdText: string, version = 0): Promise<{ kind: 'ready'; blob: Blob } | { kind: 'generating'; retryMs: number }> {
    const res = await firstValueFrom(
      this.http.get(`${this.base}/learner/certificates/${encodeURIComponent(certIdText)}/preview.png`, {
        params: new HttpParams().set('v', String(version)),
        observe: 'response',
        responseType: 'blob',
      }),
    );
    if (res.status === 202) {
      let retryMs = 5000;
      try { retryMs = Number(JSON.parse(await res.body!.text()).retry_after_ms) || 5000; } catch { /* keep default */ }
      return { kind: 'generating', retryMs };
    }
    return { kind: 'ready', blob: res.body as Blob };
  }

  // ---- helpers --------------------------------------------------------------
  /** Build HttpParams from a flat object; arrays repeat the key; skips undefined/null.
   * Param typed `object` (not Record) so interface args like MyCoursesQuery — which
   * lack an implicit index signature — are still assignable. */
  private toParams(obj?: object): HttpParams {
    let params = new HttpParams();
    if (!obj) return params;
    for (const [key, value] of Object.entries(obj)) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        for (const v of value) params = params.append(key, String(v));
      } else {
        params = params.set(key, String(value));
      }
    }
    return params;
  }
}
