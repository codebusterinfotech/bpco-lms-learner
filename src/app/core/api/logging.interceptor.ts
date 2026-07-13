// src/app/core/api/logging.interceptor.ts
import { HttpErrorResponse, HttpEventType, HttpInterceptorFn } from '@angular/common/http';
import { tap } from 'rxjs';

/**
 * DEV-ONLY request/response logger. Prints every API response body (and error
 * body) to the browser console so the mock/live API traffic is easy to inspect.
 * Registered FIRST in the interceptor chain (app.config.ts) so it observes the
 * final response after token/error/mock interceptors have run.
 */
export const loggingInterceptor: HttpInterceptorFn = (req, next) => {
  return next(req).pipe(
    tap({
      next: (event) => {
        if (event.type === HttpEventType.Response) {
          // eslint-disable-next-line no-console
          console.log(`[API] ${req.method} ${req.urlWithParams} → ${event.status}`, event.body);
        }
      },
      error: (err: HttpErrorResponse) => {
        // eslint-disable-next-line no-console
        console.error(`[API] ${req.method} ${req.urlWithParams} → ${err.status}`, err.error);
      },
    }),
  );
};
