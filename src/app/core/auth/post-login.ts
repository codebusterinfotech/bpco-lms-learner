// src/app/core/auth/post-login.ts
import { Router } from '@angular/router';
import type { LoginResponse } from './auth.models';
import type { AuthService } from './auth.service';

/** Where an admin enrols in 2FA (admin app security page). */
export const TWO_FACTOR_SETUP_URL = '/admin/settings/security';

/** The only places the API's redirectTo may send someone (GL-22). Anything else → home. */
export const SAFE_REDIRECTS = ['/', '/admin'];

/** Where a person with an admin-set temporary password chooses their own (BP-1.3). */
export const CHOOSE_PASSWORD_PATH = '/choose-password';

/**
 * One place for "where to go after a successful sign-in":
 * - admin set a temporary password → choose your own first (BP-1.3)
 * - workspace requires 2FA for admins and this admin hasn't enrolled → setup page (DEC-24)
 * - admin redirect → the separate admin build (full-page navigation)
 * - otherwise → the learner route, replacing the login/callback URL in history
 */
export function navigateAfterLogin(res: LoginResponse, router: Router, replace = false): void {
  if (res.passwordChangeRequired) {
    void router.navigate([CHOOSE_PASSWORD_PATH], { replaceUrl: true });
    return;
  }
  if (res.twoFactorSetupRequired) {
    window.location.replace(TWO_FACTOR_SETUP_URL);
    return;
  }
  const target = SAFE_REDIRECTS.includes(res.redirectTo) ? res.redirectTo : '/';
  if (target.startsWith('/admin')) {
    if (replace) window.location.replace(target);
    else window.location.href = target;
    return;
  }
  void router.navigate([target], { replaceUrl: true });
}

/**
 * After "Choose your own password": carry on exactly as after a normal sign-in
 * (2FA setup if the workspace requires it, admins to /admin, else home).
 */
export function continueAfterPasswordChoice(auth: AuthService, router: Router): void {
  const me = auth.me();
  const user = auth.currentUser();
  const isAdmin = (user?.roles ?? []).some((r) => r === 'tenant_admin' || r === 'super_admin');
  navigateAfterLogin(
    {
      user: user!,
      redirectTo: isAdmin ? '/admin' : '/',
      twoFactorSetupRequired: !!me?.twoFactorSetupRequired,
      passwordChangeRequired: false,
    },
    router,
    true,
  );
}
