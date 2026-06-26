// src/app/core/api/error.interceptor.ts
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

/**
 * Global 401 handler (api-spec.md §3 AUTH_REQUIRED): clear local auth state and
 * bounce to /login. Auth endpoints (login/central-login/refresh/logout/exchange/
 * forgot/reset/workspace-picker) are skipped — they surface their own errors to
 * the calling component instead of redirecting.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const auth = inject(AuthService);

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !req.url.includes('/auth/')) {
        auth.clearSession();
        void router.navigate(['/login']);
      }
      return throwError(() => err);
    }),
  );
};
