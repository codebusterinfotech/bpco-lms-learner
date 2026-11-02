// Unit tests for the 2FA parts of AuthService (HTTP mocked).
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { RecaptchaService } from './recaptcha.service';
import { isTwoFactorChallenge } from './auth.models';

describe('AuthService two-factor', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  const user = { id: 'u1', email: 'a@b.test', name: 'A', avatarUrl: null, roles: ['learner'], tenantId: 't1', subdomain: 'acme' };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('login returns the challenge and does NOT start a session when 2FA is on', async () => {
    const pending = auth.login('a@b.test', 'pw');
    http.expectOne('/api/v1/auth/login').flush({ twoFactorRequired: true, challengeToken: 'ch1', expiresInSec: 300 });
    const res = await pending;
    expect(isTwoFactorChallenge(res)).toBe(true);
    expect(auth.isAuthenticated).toBe(false);
  });

  it('exchange returns the challenge for a 2FA login', async () => {
    const pending = auth.exchange('ex1');
    http.expectOne('/api/v1/auth/exchange').flush({ twoFactorRequired: true, challengeToken: 'ch2', expiresInSec: 300 });
    expect(isTwoFactorChallenge(await pending)).toBe(true);
    expect(auth.isAuthenticated).toBe(false);
  });

  it('verifyTwoFactor sends code + trustDevice and starts the session', async () => {
    const pending = auth.verifyTwoFactor('ch1', ' 123456 ', true);
    const req = http.expectOne('/api/v1/auth/2fa/verify');
    expect(req.request.body).toEqual({ challengeToken: 'ch1', code: '123456', trustDevice: true });
    req.flush({ user, redirectTo: '/' });
    await Promise.resolve();
    http.expectOne('/api/v1/me').flush({ user: { ...user, mobile: null, employeeId: null, designation: null, department: null, status: 'active', createdAt: null }, tenant: { id: 't1', name: 'Acme', subdomain: 'acme', logoUrl: null, primaryColor: '#123456' }, unreadNotificationCount: 0 });
    const res = await pending;
    expect(res.redirectTo).toBe('/');
    expect(auth.isAuthenticated).toBe(true);
  });

  it('reset request: when the API asks for the captcha, it retries once with a token (SEC50)', async () => {
    vi.spyOn(TestBed.inject(RecaptchaService), 'execute').mockResolvedValue('captcha-token');
    const done = auth.requestTwoFactorReset('a@b.test', 'pw');
    http
      .expectOne('/api/v1/auth/2fa/reset/request')
      .flush({ code: 'AUTH_CAPTCHA_REQUIRED', message: 'check', details: { siteKey: 'site' } }, { status: 400, statusText: 'Bad Request' });
    await Promise.resolve();
    await new Promise((r) => setTimeout(r));
    const retry = http.expectOne('/api/v1/auth/2fa/reset/request');
    expect(retry.request.body).toEqual({ email: 'a@b.test', password: 'pw', captchaToken: 'captcha-token' });
    retry.flush({ message: 'If the details are correct, we have emailed you a code.' });
    await done;
  });

  it('reset request, confirm and cancel call the right endpoints', async () => {
    const r1 = auth.requestTwoFactorReset('a@b.test', 'pw');
    const request = http.expectOne('/api/v1/auth/2fa/reset/request');
    expect(request.request.body).toEqual({ email: 'a@b.test', password: 'pw' });
    request.flush({ message: 'If the details are correct, we have emailed you a code.' });
    await r1;

    const r2 = auth.confirmTwoFactorReset('a@b.test', ' 654321 ');
    const confirm = http.expectOne('/api/v1/auth/2fa/reset/confirm');
    expect(confirm.request.body).toEqual({ email: 'a@b.test', code: '654321' });
    confirm.flush({ resetAt: '2026-10-10T10:00:00.000Z' });
    expect((await r2).resetAt).toBe('2026-10-10T10:00:00.000Z');

    const r3 = auth.cancelTwoFactorReset('tok');
    const cancel = http.expectOne('/api/v1/auth/2fa/reset/cancel');
    expect(cancel.request.body).toEqual({ token: 'tok' });
    cancel.flush({ cancelled: true });
    await r3;
  });
});
