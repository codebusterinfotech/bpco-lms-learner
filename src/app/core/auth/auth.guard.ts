// src/app/core/auth/auth.guard.ts
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { CHOOSE_PASSWORD_PATH } from './post-login';

/** Bare authentication check — bounces unauthenticated users to /login. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isAuthenticated) {
    router.navigate(['/login']);
    return false;
  }
  return true;
};

/**
 * Sign-in page, opened fresh (a typed address or a bookmark) by someone with a live
 * session: go home instead of showing the form. In-app navigations pass, because
 * signing out goes to /login first and ends the session after. `?error` and `?twofa`
 * pass too: they carry a message or a code step for this page.
 */
export const guestGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.isAuthenticated) return true;
  if (router.currentNavigation()?.previousNavigation) return true;
  if (route.queryParamMap.has('error') || route.queryParamMap.has('twofa')) return true;
  return router.parseUrl('/');
};

/** Roles the admin app lets in; they get "Switch to admin" (admin app: APP_ROLES). */
export const ADMIN_APP_ROLES = ['tenant_admin', 'super_admin', 'manager', 'instructor'];

/** The admin build lives at /admin/ on the same host; locally it is its own dev server. */
export function adminAppUrl(): string {
  const { protocol, hostname, port } = window.location;
  return port === '4201' ? `${protocol}//${hostname}:4200/admin/` : '/admin/';
}

/**
 * App shell: a person whose admin-set password must be changed goes to
 * "Choose your own password" first (BP-1.3). The API refuses everything else.
 */
export const passwordChoiceGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.me()?.passwordChangeRequired ? inject(Router).parseUrl(CHOOSE_PASSWORD_PATH) : true;
};
