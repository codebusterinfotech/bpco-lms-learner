// src/app/core/api/error.interceptor.ts
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

/** 401 codes that are a form-level "wrong credential", NOT an expired session —
 * these must surface to the calling component instead of bouncing to /login.
 * Covers both the learner-packet and backend spellings (deferred-items #5). */
const CREDENTIAL_401_CODES = new Set(['AUTH_INVALID_CREDENTIALS', 'PASSWORD_CURRENT_WRONG']);

/**
 * Global 401 handler (api-spec.md §3 AUTH_REQUIRED): clear local auth state and
 * bounce to /login. Auth endpoints (login/central-login/refresh/logout/exchange/
 * forgot/reset/workspace-picker) are skipped — they surface their own errors to
 * the calling component instead of redirecting. Change Password's wrong-current-
 * password 401 is also skipped (Module 2 api-spec §3): the user IS still
 * authenticated, so we let the form show "Current password is incorrect."
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const auth = inject(AuthService);
  const toast = inject(MessageService);

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      // The learner error envelope carries the machine code in `error`; the auth
      // packet uses `code` — read the envelope first, fall back to the packet.
      const body = err.error as { error?: string; code?: string } | null;
      const code = body?.error ?? body?.code;
      const isCredential401 = code !== undefined && CREDENTIAL_401_CODES.has(code);
      if (err.status === 401 && !req.url.includes('/auth/') && !isCredential401) {
        auth.clearSession();
        void router.navigate(['/login']);
      } else if (err.status === 403 && code === 'AUTHZ_FORBIDDEN') {
        // Account deactivated mid-session — drop the session and bounce to login.
        auth.clearSession();
        void router.navigate(['/login']);
        toast.add({
          severity: 'error',
          summary: 'Your account has been deactivated',
          life: 6000,
        });
      }
      return throwError(() => err);
    }),
  );
};
