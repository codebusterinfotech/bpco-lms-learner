// src/app/core/invites/invites.service.ts
import type { TwoFactorChallenge } from '../auth/auth.models';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { normalizeMe } from '../auth/me-normalize';
import type { AcceptInviteResponse, InvitePreviewResponse } from './invites.models';

const WEB_PLATFORM = new HttpHeaders({ 'X-Client-Platform': 'web' });

/**
 * HTTP wrapper for the UNAUTHENTICATED invite endpoints (Module 2 api-spec
 * §4-5). No auth header needed; the token interceptor still attaches cookies
 * (harmless — the backend ignores them here).
 */
@Injectable({ providedIn: 'root' })
export class InvitesService {
  private http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  /** GET /invites/{token} — preview (does NOT consume the token). */
  preview(token: string): Observable<InvitePreviewResponse> {
    return this.http.get<InvitePreviewResponse>(
      `${this.base}/invites/${encodeURIComponent(token)}`,
      { headers: WEB_PLATFORM },
    );
  }

  /** POST /invites/{token}/accept — consume token, set password, auto-login. */
  /** Signed in, or (SEC56) the code step first when the person already has 2FA on. */
  accept(token: string, password: string): Observable<AcceptInviteResponse | TwoFactorChallenge> {
    return this.http
      .post<unknown>(
        `${this.base}/invites/${encodeURIComponent(token)}/accept`,
        { password },
        { headers: WEB_PLATFORM },
      )
      .pipe(
        map((raw): AcceptInviteResponse | TwoFactorChallenge => {
          const challenge = raw as Partial<TwoFactorChallenge>;
          if (challenge.twoFactorRequired === true && challenge.challengeToken) return challenge as TwoFactorChallenge;
          const me = normalizeMe(raw as never);
          const r = raw as { redirectTo?: string; twoFactorSetupRequired?: boolean; passwordChangeRequired?: boolean };
          return {
            user: me.user,
            tenant: me.tenant,
            redirectTo: r.redirectTo ?? '/',
            twoFactorSetupRequired: !!r.twoFactorSetupRequired,
            passwordChangeRequired: !!r.passwordChangeRequired,
          };
        }),
      );
  }
}
