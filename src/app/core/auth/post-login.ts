// src/app/core/auth/post-login.ts
import { Router } from '@angular/router';
import type { LoginResponse } from './auth.models';

/** Where an admin enrols in 2FA (admin app security page). */
export const TWO_FACTOR_SETUP_URL = '/admin/settings/security';

/**
 * One place for "where to go after a successful sign-in":
 * - workspace requires 2FA for admins and this admin hasn't enrolled → setup page (DEC-24)
 * - admin redirect → the separate admin build (full-page navigation)
 * - otherwise → the learner route, replacing the login/callback URL in history
 */
export function navigateAfterLogin(res: LoginResponse, router: Router, replace = false): void {
  if (res.twoFactorSetupRequired) {
    window.location.replace(TWO_FACTOR_SETUP_URL);
    return;
  }
  const target = res.redirectTo || '/';
  if (target.startsWith('/admin')) {
    if (replace) window.location.replace(target);
    else window.location.href = target;
    return;
  }
  void router.navigate([target], { replaceUrl: true });
}
