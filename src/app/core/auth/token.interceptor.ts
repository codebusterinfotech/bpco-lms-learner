// src/app/core/auth/token.interceptor.ts
import { HttpInterceptorFn } from '@angular/common/http';

/**
 * Sends the httpOnly `elevity_auth` / `elevity_refresh` cookies with every
 * request (api-spec.md §2.2). Functional interceptor — registered in
 * app.config.ts via withInterceptors.
 */
export const tokenInterceptor: HttpInterceptorFn = (req, next) =>
  next(req.clone({ withCredentials: true }));
