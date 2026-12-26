// SW17 sign-in from the client's own app in the learner app (the build setting environment.ssoOnly).
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { convertToParamMap, Router, UrlTree, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { environment } from '../../../environments/environment';
import { routes } from '../../app.routes';
import { AuthService } from './auth.service';
import {
  hasOwnPassword,
  learnerOnly,
  ownPasswordPage,
  passwordSignInPage,
  signedOutPage,
  signedOutReason,
  signedOutReasonFor,
  ssoLoginUrl,
  ssoOnly,
  ssoOnlyPage,
} from './sso';

describe('SW17 sign-in from the client app (learner app)', () => {
  const auth = {
    isAuthenticated: false,
    roles: ['learner'] as string[],
    me: () => ({ user: { roles: auth.roles }, passwordChangeRequired: false }),
  };

  const setUp = (sso: boolean, withRoutes = false) => {
    environment.ssoOnly = sso;
    TestBed.configureTestingModule({
      providers: [
        provideRouter(withRoutes ? routes : []),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: AuthService, useValue: auth },
      ],
    });
    return TestBed.inject(Router);
  };

  const run = (guard: typeof passwordSignInPage, query: Record<string, string> = {}) =>
    TestBed.runInInjectionContext(() => guard({ queryParamMap: convertToParamMap(query) } as never, {} as never));

  const urlOf = (res: unknown) => (res instanceof UrlTree ? TestBed.inject(Router).serializeUrl(res) : res);

  beforeEach(() => {
    auth.isAuthenticated = false;
    auth.roles = ['learner'];
  });

  afterEach(() => {
    environment.ssoOnly = false;
    environment.ssoLoginUrl = null;
  });

  it('SSO-F01 SW17: the setting is off unless the build turns it on, and the app address must be a web address', () => {
    expect(ssoOnly()).toBe(false);
    expect(ssoOnly(true)).toBe(true);
    expect(ssoLoginUrl()).toBeNull();
    expect(ssoLoginUrl('https://portal.example.com/')).toBe('https://portal.example.com/');
    expect(ssoLoginUrl('  ')).toBeNull();
    expect(ssoLoginUrl('javascript:alert(1)')).toBeNull();
  });

  it('SSO-F02 SW17: only a person who is just a learner loses the password, and only with the setting on', () => {
    expect(learnerOnly(['learner'])).toBe(true);
    expect(learnerOnly([])).toBe(true);
    expect(learnerOnly(['learner', 'manager'])).toBe(false);
    expect(hasOwnPassword(['learner'], true)).toBe(false);
    expect(hasOwnPassword(['learner', 'instructor'], true)).toBe(true);
    expect(hasOwnPassword(['learner'], false)).toBe(true);
  });

  it('SSO-F03 SW17: with the setting on, a password sign-in page sends the person to the signed-out page', () => {
    setUp(true);
    expect(urlOf(run(passwordSignInPage))).toBe('/signed-out');
    // also with the extras the sign-in page used to take: no part of it stays reachable
    expect(urlOf(run(passwordSignInPage, { error: 'AUTH_GOOGLE_EMAIL_NOT_FOUND' }))).toBe('/signed-out');
    expect(urlOf(run(passwordSignInPage, { twofa: 'challenge-1' }))).toBe('/signed-out');
  });

  it('SSO-F04 SW17: with the setting off, the password sign-in pages open and the signed-out page does not exist', () => {
    setUp(false);
    expect(run(passwordSignInPage)).toBe(true);
    expect(urlOf(run(ssoOnlyPage))).toBe('/login');
  });

  it('SSO-F05 SW17: "Change password" is closed for a learner with the setting on, open for a manager and with it off', () => {
    setUp(true);
    expect(urlOf(run(ownPasswordPage))).toBe('/profile');
    auth.roles = ['learner', 'manager'];
    expect(run(ownPasswordPage)).toBe(true);
    auth.roles = ['learner'];
    environment.ssoOnly = false;
    expect(run(ownPasswordPage)).toBe(true);
  });

  it('SSO-F06 SW17: the signed-out page sends a signed-in person home, but stays when it carries a reason', () => {
    setUp(true);
    expect(run(signedOutPage)).toBe(true);
    auth.isAuthenticated = true;
    expect(urlOf(run(signedOutPage))).toBe('/');
    expect(run(signedOutPage, { reason: 'no-access' })).toBe(true);
    expect(urlOf(run(signedOutPage, { reason: 'made-up' }))).toBe('/');
  });

  it('SSO-F07 SW17: the reason on the address is one of a fixed set of words, and a refused sign-in maps to one of them', () => {
    expect(signedOutReason('link')).toBe('link');
    expect(signedOutReason('blocked')).toBe('blocked');
    expect(signedOutReason('no-access')).toBe('no-access');
    expect(signedOutReason('admin')).toBe('admin');
    expect(signedOutReason('other')).toBeNull();
    expect(signedOutReason(null)).toBeNull();
    expect(signedOutReasonFor('AUTH_ACCOUNT_DEACTIVATED')).toBe('blocked');
    expect(signedOutReasonFor('AUTH_ACCOUNT_DISABLED')).toBe('blocked');
    expect(signedOutReasonFor('AUTH_ACCOUNT_LOCKED')).toBe('blocked');
    expect(signedOutReasonFor('AUTH_EXCHANGE_TOKEN_INVALID')).toBe('link');
    expect(signedOutReasonFor(undefined)).toBe('link');
  });

  it('SSO-F08 SW17: with the setting on, the sign-in, forgot-password and new-password addresses end on the signed-out page', async () => {
    const router = setUp(true, true);
    for (const path of ['/login', '/forgot-password', '/reset-password?token=abc']) {
      await router.navigateByUrl(path);
      expect(router.url).toBe('/signed-out');
    }
  });

  it('SSO-F09 SW17: with the setting on, a person without a session who opens a learner page ends on the signed-out page', async () => {
    const router = setUp(true, true);
    // The guard of the learner pages starts its own move to /login, so wait for that one to end.
    await router.navigateByUrl('/courses');
    await vi.waitFor(() => expect(router.url).toBe('/signed-out'));
  });

  it('SSO-F10 SW17: with the setting on, a learner who opens "Change password" by its address ends on the profile page', async () => {
    const router = setUp(true, true);
    auth.isAuthenticated = true;
    await router.navigateByUrl('/profile/change-password');
    expect(router.url).toBe('/profile');
  });

  it('SSO-F11 SW17: with the setting off, the sign-in page stays and the signed-out address goes to it', async () => {
    const router = setUp(false, true);
    await router.navigateByUrl('/login');
    expect(router.url).toBe('/login');
    await router.navigateByUrl('/signed-out');
    expect(router.url).toBe('/login');
    await router.navigateByUrl('/forgot-password');
    expect(router.url).toBe('/forgot-password');
  });

  it('STK-F01 SW26: the refusals of the sign-in with the client app token map to a reason, and "later" is a reason of its own', () => {
    expect(signedOutReason('later')).toBe('later');
    expect(signedOutReasonFor('SSO_USER_BLOCKED')).toBe('blocked');
    expect(signedOutReasonFor('SSO_USER_NOT_FOUND')).toBe('no-access');
    expect(signedOutReasonFor('SSO_USER_AMBIGUOUS')).toBe('no-access');
    expect(signedOutReasonFor('SSO_NOT_FOR_THIS_ACCOUNT')).toBe('admin');
    expect(signedOutReasonFor('AUTH_RATE_LIMITED')).toBe('later');
    expect(signedOutReasonFor('SSO_TOKEN_EXPIRED')).toBe('link');
    expect(signedOutReasonFor('SSO_TOKEN_INVALID')).toBe('link');
    expect(signedOutReasonFor('RESOURCE_NOT_FOUND')).toBe('link');
  });

  it('STK-F02 SW26: with the setting on, the arrival address and the test page open without a session', async () => {
    const router = setUp(true, true);
    await router.navigateByUrl('/sso?t=abc');
    expect(router.url).toBe('/sso?t=abc');
    await router.navigateByUrl('/sso-test');
    expect(router.url).toBe('/sso-test');
  });

  it('STK-F03 SW26: with the setting off (the normal product) neither address exists: both go to the sign-in page', async () => {
    const router = setUp(false, true);
    await router.navigateByUrl('/sso?t=abc');
    expect(router.url).toBe('/login');
    await router.navigateByUrl('/sso-test');
    expect(router.url).toBe('/login');
  });
});
