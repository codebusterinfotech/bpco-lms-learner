// src/app/core/api/mock/learner-mock.ts
// -----------------------------------------------------------------------------
// DEV-ONLY request matcher for the Module 4 learner runtime (api-spec.md §1–§6,
// 17 endpoints). Hooked into mock-api.interceptor.ts BEFORE the auth dispatch:
// matchLearner() returns an Observable for any /learner/* route it recognises, or
// null so the interceptor falls through to the auth mock for everything else.
//
// Wire format mirrors the CONFIRMED-LIVE API (snake_case) and the project's own
// model contract. Errors use the LIVE learner envelope { error, message, details }
// (distinct from the auth mock's { statusCode, code, ... } body). Success + error
// latency both match the auth mock's 450ms artificial delay.
// -----------------------------------------------------------------------------
import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { Observable, delay, mergeMap, of, throwError, timer } from 'rxjs';
import type { LearnerApiError } from '../../../features/learn/models/learner.models';
import {
  attemptHistory,
  buildCertificates,
  buildCourseDetail,
  buildHome,
  buildLesson,
  buildMyCourses,
  buildNotifications,
  certificateDownload,
  certificatePdf,
  completionSummary,
  getAttempt,
  markAllNotificationsRead,
  markLessonComplete,
  markNotificationRead,
  savePosition,
  startAttempt,
  saveAnswers,
  submitAttempt,
  toggleFlag,
  type LearnerErr,
  type LearnerResult,
} from './learner-fixtures';

// Same artificial latency as the auth mock (mock-api.interceptor.ts).
const DELAY_MS = 450;

function ok(body: unknown, status: number): Observable<HttpResponse<unknown>> {
  // 204 responses carry no body.
  const response = status === 204 ? new HttpResponse({ status }) : new HttpResponse({ status, body });
  return of(response).pipe(delay(DELAY_MS));
}
function fail(e: LearnerErr): Observable<HttpResponse<unknown>> {
  const body: LearnerApiError = { error: e.error, message: e.message };
  if (e.details) body.details = e.details;
  // delay() only time-shifts `next`, not errors — mirror the auth mock and switch
  // to the error after a timer so failures share the success latency.
  return timer(DELAY_MS).pipe(
    mergeMap(() => throwError(() => new HttpErrorResponse({ status: e.status, error: body }))),
  );
}
function respond(result: LearnerResult): Observable<HttpResponse<unknown>> {
  if ('error' in result) return fail(result);
  return ok(result.body, result.status);
}

/**
 * Match a /learner/* route. Returns an Observable for handled routes, or null so
 * the interceptor continues to the auth mock (non-learner paths + the un-mocked
 * SSE stream both fall through).
 */
export function matchLearner(
  path: string,
  method: string,
  body: unknown,
  params: URLSearchParams,
  userId?: string,
): Observable<HttpResponse<unknown>> | null {
  if (!path.startsWith('/learner/')) return null;

  // SSE is not mocked — fall through (interceptor 404s it).
  if (path === '/learner/notifications/stream') return null;

  let m: RegExpMatchArray | null;

  // --- §1 Library + home -----------------------------------------------------
  if (path === '/learner/home' && method === 'GET') return respond(buildHome(params));
  // Sidebar: Alice holds a certificate, so the Certificates link shows (user 2026-11-14).
  if (path === '/learner/nav' && method === 'GET') return ok({ show_certificates: true }, 200);
  if (path === '/learner/my-courses' && method === 'GET') return respond(buildMyCourses(params));

  // --- §6 Notifications (before the generic /courses matchers) ---------------
  if (path === '/learner/notifications' && method === 'GET') {
    return respond(buildNotifications(params, userId));
  }
  if (path === '/learner/notifications/mark-all-read' && method === 'POST') {
    return respond(markAllNotificationsRead());
  }
  m = path.match(/^\/learner\/notifications\/([^/]+)\/read$/);
  if (m && method === 'PATCH') return respond(markNotificationRead(m[1]));

  // --- §2 Course shell + lesson fetch ----------------------------------------
  m = path.match(/^\/learner\/courses\/([^/]+)\/lessons\/([^/]+)\/complete$/);
  if (m && method === 'POST') return respond(markLessonComplete(m[1], m[2], body));

  m = path.match(/^\/learner\/courses\/([^/]+)\/lessons\/([^/]+)\/position$/);
  if (m && method === 'PATCH') return respond(savePosition(m[1], m[2], body));

  m = path.match(/^\/learner\/courses\/([^/]+)\/lessons\/([^/]+)$/);
  if (m && method === 'GET') return respond(withFreshLinks(buildLesson(m[1], m[2])));

  m = path.match(/^\/learner\/courses\/([^/]+)$/);
  if (m && method === 'GET') return respond(buildCourseDetail(m[1]));

  // --- §4 Quiz runtime -------------------------------------------------------
  m = path.match(/^\/learner\/quizzes\/([^/]+)\/attempts$/);
  if (m && method === 'POST') return respond(startAttempt(m[1]));
  if (m && method === 'GET') return respond(attemptHistory(m[1]));

  m = path.match(/^\/learner\/attempts\/([^/]+)\/answers$/);
  if (m && method === 'PATCH') return respond(saveAnswers(m[1], body));

  m = path.match(/^\/learner\/attempts\/([^/]+)\/flag$/);
  if (m && method === 'PATCH') return respond(toggleFlag(m[1], body));

  m = path.match(/^\/learner\/attempts\/([^/]+)\/submit$/);
  if (m && method === 'POST') return respond(submitAttempt(m[1]));

  m = path.match(/^\/learner\/attempts\/([^/]+)$/);
  if (m && method === 'GET') return respond(getAttempt(m[1]));

  // --- §5 Completion + certificate -------------------------------------------
  m = path.match(/^\/learner\/enrolments\/([^/]+)\/completion-summary$/);
  if (m && method === 'GET') return respond(completionSummary(m[1]));

  m = path.match(/^\/learner\/enrolments\/([^/]+)\/certificate\.pdf$/);
  if (m && method === 'GET') return respond(certificatePdf(m[1]));

  // --- §7 Certificates (Module 6) --------------------------------------------
  if (path === '/learner/certificates' && method === 'GET') return respond(buildCertificates(params));
  m = path.match(/^\/learner\/certificates\/([^/]+)\/download$/);
  if (m && method === 'GET') return respond(certificateDownload(m[1]));

  // Recognised prefix but no method/route match → 404 (obvious during dev).
  return fail({ status: 404, error: 'not_found', message: `No learner mock for ${method} ${path}` });
}

// SEC61: the real API signs lesson file links on every fetch (they run out after 2 to 3
// hours), so a second fetch of a lesson gives fresh links. The mock does the same with a
// counter, which lets the viewers' quiet link renewal (DEC-76) run here too.
let linkSerial = 0;
const FILE_LINK_KEYS = /^(storage_url|thumbnail_(small|medium|large)_url)$/;
function withFreshLinks<T>(lesson: T): T {
  const sig = ++linkSerial;
  return JSON.parse(JSON.stringify(lesson), (key: string, value: unknown) =>
    FILE_LINK_KEYS.test(key) && typeof value === 'string' && value
      ? `${value}${value.includes('?') ? '&' : '?'}sig=${sig}`
      : value,
  ) as T;
}
