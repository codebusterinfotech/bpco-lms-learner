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
 * App shell: a person whose admin-set password must be changed goes to
 * "Choose your own password" first (BP-1.3). The API refuses everything else.
 */
export const passwordChoiceGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.me()?.passwordChangeRequired ? inject(Router).parseUrl(CHOOSE_PASSWORD_PATH) : true;
};
