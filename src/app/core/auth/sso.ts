// src/app/core/auth/sso.ts
//
// SW17 sign-in from the client's own app (client copy, build setting environment.ssoOnly).
// With it on, the learner site has no sign-in page: people arrive signed in from the client's
// app through /auth/callback, and every password page of the learner sends them to
// "/signed-out". With it off the product is unchanged, and that is what the tests run.
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { guestGuard } from './auth.guard';
import { AuthService } from './auth.service';

/** Where a person without a session lands when SSO is on. */
export const SIGNED_OUT_PATH = '/signed-out';

export function ssoOnly(configured: boolean = environment.ssoOnly): boolean {
  return configured === true;
}

/** The client's app, for the button on the signed-out page; null = no button. */
export function ssoLoginUrl(configured: string | null = environment.ssoLoginUrl): string | null {
  const url = (configured ?? '').trim();
  return /^https?:\/\//i.test(url) ? url : null;
}

/** No role but learner. People with an admin-app role keep their password (admin sign-in page). */
export function learnerOnly(roles: readonly string[] | null | undefined): boolean {
  return (roles ?? []).every((r) => r === 'learner');
}

/** "Change password" exists for a person who has a password: everyone, except a learner when SSO is on. */
export function hasOwnPassword(roles: readonly string[] | null | undefined, sso: boolean = ssoOnly()): boolean {
  return !(sso && learnerOnly(roles));
}

/** Why the person is on the signed-out page (the ?reason= of the address). */
export type SignedOutReason = 'link' | 'blocked' | 'no-access' | 'admin';
const REASONS: readonly SignedOutReason[] = ['link', 'blocked', 'no-access', 'admin'];
export function signedOutReason(value: string | null | undefined): SignedOutReason | null {
  return REASONS.includes(value as SignedOutReason) ? (value as SignedOutReason) : null;
}

/** The API's refusals that mean "this person is switched off"; every other refusal is a dead link. */
const BLOCKED_CODES = ['AUTH_ACCOUNT_DEACTIVATED', 'AUTH_ACCOUNT_DISABLED', 'AUTH_ACCOUNT_LOCKED'];
export function signedOutReasonFor(code: string | null | undefined): SignedOutReason {
  return BLOCKED_CODES.includes(code ?? '') ? 'blocked' : 'link';
}

/** A page of the password sign-in (sign in, forgot password, new password): gone when SSO is on. */
export const passwordSignInPage: CanActivateFn = () => (ssoOnly() ? inject(Router).parseUrl(SIGNED_OUT_PATH) : true);

/** The signed-out page only exists when SSO is on; otherwise the sign-in page is the place. */
export const ssoOnlyPage: CanActivateFn = () => (ssoOnly() ? true : inject(Router).parseUrl('/login'));

/**
 * The signed-out page, opened fresh by a person with a live session: home, as on the sign-in
 * page (guestGuard). With a reason it always opens: a sign-in was just refused in this browser,
 * and the page then ends the session that was open (it may be another person's).
 */
export const signedOutPage: CanActivateFn = (route, state) =>
  signedOutReason(route.queryParamMap.get('reason')) ? true : guestGuard(route, state);

/** "Change password": not for a person who is only a learner when SSO is on (they have no password). */
export const ownPasswordPage: CanActivateFn = () =>
  hasOwnPassword(inject(AuthService).me()?.user?.roles) ? true : inject(Router).parseUrl('/profile');
