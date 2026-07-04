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
  CertificateListItem,
  CertificatesListResponse,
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
  SaveAnswersBody,
  SubmitResponse,
} from '../models/learner.models';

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

  savePosition(enrolmentId: string, lessonId: string, body: PositionSaveBody): Promise<void> {
    return firstValueFrom(
      this.http.patch<void>(this.positionUrl(enrolmentId, lessonId), body),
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
      this.http.get<CertificatesListResponse>(`${this.base}/learner/certificates`, {
        params: this.toParams(query),
      }),
    );
  }

  /** GET .../download. Mock returns 200 { ready, certificate } (the client then
   *  renders the certificate inline + opens a printable version); the live
   *  backend 302s to a Bunny signed PDF. Throws on 410 revoked / 404 missing. */
  downloadCertificate(certIdText: string): Promise<{ ready: boolean; certificate: CertificateListItem }> {
    return firstValueFrom(
      this.http.get<{ ready: boolean; certificate: CertificateListItem }>(
        `${this.base}/learner/certificates/${encodeURIComponent(certIdText)}/download`,
      ),
    );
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
