// src/app/core/api/api-error.ts
import { HttpErrorResponse } from '@angular/common/http';

/** Backend structured error envelope (api-spec.md §2.5). */
export interface ApiErrorBody {
  statusCode?: number;
  code?: string;
  message?: string;
  details?: Record<string, unknown>;
  requestId?: string;
}

/** Normalise any thrown value (HttpErrorResponse, app error, unknown) to a code + message. */
export function apiError(err: unknown): ApiErrorBody {
  if (err instanceof HttpErrorResponse) {
    const body = err.error;
    if (body && typeof body === 'object') return body as ApiErrorBody;
    return {
      statusCode: err.status,
      code: 'INTERNAL_ERROR',
      message: typeof body === 'string' && body ? body : err.message,
    };
  }
  if (err && typeof err === 'object' && 'code' in err) {
    return err as ApiErrorBody;
  }
  return { code: 'INTERNAL_ERROR', message: 'Something went wrong.' };
}
