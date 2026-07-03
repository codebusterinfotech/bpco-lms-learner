// src/app/core/profile/me.service.ts
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { MeResponse, MeUser } from '../auth/auth.models';
import { normalizeMe, normalizeMeUser } from '../auth/me-normalize';
import type { ChangePasswordDto, ChangePasswordResult, UpdateMeDto } from './profile.models';

/** X-Client-Platform mirrors the auth calls (api-spec §2). */
const WEB_PLATFORM = new HttpHeaders({ 'X-Client-Platform': 'web' });

/**
 * HTTP wrapper for the authenticated /me endpoints (Module 2 api-spec §1-3).
 * Every response is passed through the normalizers so callers get the canonical
 * `{ user, tenant }` shape regardless of the backend's wire envelope.
 */
@Injectable({ providedIn: 'root' })
export class MeService {
  private http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  /** GET /me — full profile for the My Profile screen / boot refresh. */
  get(): Observable<MeResponse> {
    return this.http
      .get<unknown>(`${this.base}/me`, { headers: WEB_PLATFORM })
      .pipe(map((raw) => normalizeMe(raw as never)));
  }

  /** PATCH /me — diff of changed editable fields. Returns the updated user. */
  update(dto: UpdateMeDto): Observable<MeUser> {
    return this.http
      .patch<unknown>(`${this.base}/me`, dto, { headers: WEB_PLATFORM })
      .pipe(map((raw) => normalizeMeUser(raw as never)));
  }

  /**
   * POST /me/change-password. Observes the full response so we handle BOTH a
   * 204 (backend spec, no body) and a 200 `{ otherSessionsRevoked }` (learner
   * packet) — otherSessionsRevoked is null when the backend didn't report it.
   */
  changePassword(dto: ChangePasswordDto): Observable<ChangePasswordResult> {
    return this.http
      .post<{ passwordChangedAt?: string; otherSessionsRevoked?: number } | null>(
        `${this.base}/me/change-password`,
        dto,
        { headers: WEB_PLATFORM, observe: 'response' },
      )
      .pipe(
        map((res) => ({
          passwordChangedAt: res.body?.passwordChangedAt ?? null,
          otherSessionsRevoked: res.body?.otherSessionsRevoked ?? null,
        })),
      );
  }
}
