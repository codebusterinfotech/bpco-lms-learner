// SW26: the page the client's app sends a person to, with its token in the address (/sso?t=<token>).
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { SsoApiService } from '../../../core/api/sso-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { SsoEntryComponent } from './sso-entry.component';

describe('SW26 arrival from the client app with its token (learner app)', () => {
  const auth = { isAuthenticated: false };
  const api = { token: vi.fn() };
  const router = { navigate: vi.fn(async () => true) };

  const refuse = (status: number, code?: string) =>
    new HttpErrorResponse({ status, error: code ? { statusCode: status, code, message: 'refused' } : null });

  const open = async (query: Record<string, string>) => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
        { provide: AuthService, useValue: auth },
        { provide: SsoApiService, useValue: api },
        { provide: Router, useValue: router },
      ],
    });
    const fixture = TestBed.createComponent(SsoEntryComponent);
    await fixture.componentInstance.ngOnInit();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    auth.isAuthenticated = false;
    api.token.mockReset();
    router.navigate.mockClear();
  });

  it('STK-F10 SW26: the token of the address goes to the API as it is, and the one-time code it gives opens the sign-in callback in place of this address', async () => {
    api.token.mockResolvedValue({ url: 'https://lms.example.com/auth/callback?exchange=abc123', expiresInSec: 60 });
    await open({ t: 'TOK+en/with=' });
    expect(api.token).toHaveBeenCalledTimes(1);
    expect(api.token).toHaveBeenCalledWith('TOK+en/with=');
    // Only the code is taken from the answer: the person stays on the site they are on.
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/auth/callback'], { queryParams: { exchange: 'abc123' }, replaceUrl: true });
  });

  it('STK-F11 SW26: each refusal ends on the signed-out page with its reason', async () => {
    const cases: [number, string | undefined, string][] = [
      [403, 'SSO_TOKEN_EXPIRED', 'link'],
      [403, 'SSO_TOKEN_INVALID', 'link'],
      [404, 'SSO_USER_NOT_FOUND', 'no-access'],
      [409, 'SSO_USER_AMBIGUOUS', 'no-access'],
      [403, 'SSO_USER_BLOCKED', 'blocked'],
      [403, 'SSO_NOT_FOR_THIS_ACCOUNT', 'admin'],
      [429, 'AUTH_RATE_LIMITED', 'later'],
      [404, 'RESOURCE_NOT_FOUND', 'link'], // this sign-in is switched off on the API
      [0, undefined, 'link'], // no answer at all
    ];
    for (const [status, code, reason] of cases) {
      api.token.mockRejectedValue(refuse(status, code));
      await open({ t: 'x' });
      expect(router.navigate).toHaveBeenCalledWith(['/signed-out'], { queryParams: { reason }, replaceUrl: true });
      expect(router.navigate).toHaveBeenCalledTimes(1);
      router.navigate.mockClear();
      TestBed.resetTestingModule();
    }
  });

  it('STK-F12 SW26: the address without a token asks nothing of the API: the signed-out page, or home for a signed-in person', async () => {
    await open({});
    expect(api.token).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/signed-out'], { replaceUrl: true });
    TestBed.resetTestingModule();
    router.navigate.mockClear();
    await open({ t: '   ' });
    expect(api.token).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/signed-out'], { replaceUrl: true });
    TestBed.resetTestingModule();
    router.navigate.mockClear();
    auth.isAuthenticated = true;
    await open({});
    expect(router.navigate).toHaveBeenCalledWith(['/'], { replaceUrl: true });
  });

  it('STK-F13 SW26: an answer without a one-time code counts as a dead link', async () => {
    for (const answer of [{ url: 'https://lms.example.com/somewhere', expiresInSec: 60 }, { url: 'not an address' }, {}, null]) {
      api.token.mockResolvedValue(answer);
      await open({ t: 'x' });
      expect(router.navigate).toHaveBeenCalledWith(['/signed-out'], { queryParams: { reason: 'link' }, replaceUrl: true });
      router.navigate.mockClear();
      TestBed.resetTestingModule();
    }
  });

  it('STK-F14 SW26: while it waits the page says "Signing you in", for a screen reader too', async () => {
    api.token.mockReturnValue(new Promise(() => undefined)); // never answers
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ t: 'x' }) } } },
        { provide: AuthService, useValue: auth },
        { provide: SsoApiService, useValue: api },
        { provide: Router, useValue: router },
      ],
    });
    const fixture = TestBed.createComponent(SsoEntryComponent);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('h1')?.textContent).toContain('Signing you in');
    expect(page.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe('Signing you in');
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
