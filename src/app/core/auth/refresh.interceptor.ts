// src/app/core/auth/refresh.interceptor.ts
import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { apiError } from '../api/api-error';
import { AuthService } from './auth.service';

/**
 * Renew and retry (BP-1.4, GL-44). The access token lives 1 hour; when a
 * request fails because it expired (or the access cookie is gone), renew the
 * session once with the refresh cookie and repeat the request. Many requests
 * failing together share one renewal. If renewal fails, the original 401 goes
 * on to the error interceptor, which sends the person to sign-in as before.
 *
 * Registered after errorInterceptor so it sees the 401 first.
 */
export const refreshInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  return next(req).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse) || !shouldRenew(req, err)) return throwError(() => err);
      return from(auth.renewOnce()).pipe(switchMap((ok) => (ok ? next(req) : throwError(() => err))));
    }),
  );
};

/** Only an expired / missing access token is worth a renewal; auth endpoints never are. */
export function shouldRenew(req: HttpRequest<unknown>, err: HttpErrorResponse): boolean {
  if (err.status !== 401 || req.url.includes('/auth/')) return false;
  const code = apiError(err).code;
  return code === 'AUTH_TOKEN_EXPIRED' || code === 'AUTH_REQUIRED';
}
