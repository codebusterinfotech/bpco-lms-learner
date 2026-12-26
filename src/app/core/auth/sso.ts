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

/** SW26: where the client's app sends a person's browser, with its token: /sso?t=<token>. */
export const SSO_ENTRY_PATH = '/sso';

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
export type SignedOutReason = 'link' | 'blocked' | 'no-access' | 'admin' | 'later';
const REASONS: readonly SignedOutReason[] = ['link', 'blocked', 'no-access', 'admin', 'later'];
export function signedOutReason(value: string | null | undefined): SignedOutReason | null {
  return REASONS.includes(value as SignedOutReason) ? (value as SignedOutReason) : null;
}

/** What a refusal of the API means for the person; every refusal not named here is a dead link. */
const REASON_OF_CODE = new Map<string, SignedOutReason>([
  ['AUTH_ACCOUNT_DEACTIVATED', 'blocked'],
  ['AUTH_ACCOUNT_DISABLED', 'blocked'],
  ['AUTH_ACCOUNT_LOCKED', 'blocked'],
  // SW26: the sign-in with the token of the client's app (POST /sso/token)
  ['SSO_USER_BLOCKED', 'blocked'],
  ['SSO_USER_NOT_FOUND', 'no-access'],
  ['SSO_USER_AMBIGUOUS', 'no-access'],
  ['SSO_NOT_FOR_THIS_ACCOUNT', 'admin'],
  ['AUTH_RATE_LIMITED', 'later'],
]);
export function signedOutReasonFor(code: string | null | undefined): SignedOutReason {
  return REASON_OF_CODE.get(code ?? '') ?? 'link';
}

/** One value of the query part of an address the API gave, or null (also when it is not an address at all). */
export function addressParam(url: unknown, name: string): string | null {
  if (typeof url !== 'string') return null;
  try {
    return new URL(url, window.location.origin).searchParams.get(name) || null;
  } catch {
    return null;
  }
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
