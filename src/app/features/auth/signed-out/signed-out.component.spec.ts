// SW17: the page a person without a session sees when the learner site has no sign-in page.
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { SignedOutComponent } from './signed-out.component';

describe('SW17 signed-out page (learner app)', () => {
  const auth = { isAuthenticated: false, logout: vi.fn(async () => undefined) };

  const open = (query: Record<string, string> = {}): HTMLElement => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
        { provide: AuthService, useValue: auth },
      ],
    });
    const fixture = TestBed.createComponent(SignedOutComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const text = (page: HTMLElement, id: string) =>
    page.querySelector(`[data-testid="${id}"]`)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;

  beforeEach(() => {
    auth.isAuthenticated = false;
    auth.logout.mockClear();
  });

  afterEach(() => {
    environment.brandName = null;
    environment.ssoLoginUrl = null;
  });

  it('SSO-F20 SW17: the page names the client app, or a neutral name when the build has no client name', () => {
    environment.brandName = 'BPCO';
    expect(text(open(), 'signed-out-title')).toBe('Sign in from the BPCO app');
    TestBed.resetTestingModule();
    environment.brandName = null;
    const page = open();
    expect(text(page, 'signed-out-title')).toBe("Sign in from your organisation's app");
    expect(text(page, 'signed-out-body')).toContain('no sign-in page of its own');
  });

  it('SSO-F21 SW17: no reason on the address means no notice', () => {
    expect(open().querySelector('[data-testid="signed-out-notice"]')).toBeNull();
    TestBed.resetTestingModule();
    expect(open({ reason: 'made-up' }).querySelector('[data-testid="signed-out-notice"]')).toBeNull();
  });

  it('SSO-F22 SW17: each reason shows its own notice', () => {
    const notices: Record<string, string> = {
      link: 'has ended or was used already',
      blocked: 'switched off',
      'no-access': 'do not have access',
      admin: 'admin site',
    };
    for (const [reason, part] of Object.entries(notices)) {
      const notice = open({ reason }).querySelector('[data-testid="signed-out-notice"]');
      expect(notice?.textContent).toContain(part);
      expect(notice?.getAttribute('role')).toBe('alert');
      TestBed.resetTestingModule();
    }
  });

  it('SSO-F23 SW17: the button to the client app shows only when its address is set', () => {
    expect(open().querySelector('[data-testid="signed-out-app-link"]')).toBeNull();
    TestBed.resetTestingModule();
    environment.ssoLoginUrl = 'https://portal.example.com/';
    const link = open().querySelector<HTMLAnchorElement>('[data-testid="signed-out-app-link"]');
    expect(link?.getAttribute('href')).toBe('https://portal.example.com/');
  });

  it('SSO-F24 SW17: people with a password get the link to the admin sign-in page', () => {
    const link = open().querySelector<HTMLAnchorElement>('[data-testid="signed-out-admin-link"]');
    expect(link?.getAttribute('href')).toBe('/admin/login');
  });

  it('SSO-F25 SW17: a refused sign-in ends the session that was open in this browser', () => {
    auth.isAuthenticated = true;
    open({ reason: 'no-access' });
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });

  it('SSO-F26 SW17: without a reason, or without a session, nothing is signed out', () => {
    auth.isAuthenticated = true;
    open();
    expect(auth.logout).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    auth.isAuthenticated = false;
    open({ reason: 'blocked' });
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('STK-F04 SW26: too many sign-in tries from one network get their own notice: wait, then come again from the app', () => {
    environment.brandName = 'BPCO';
    const notice = open({ reason: 'later' }).querySelector('[data-testid="signed-out-notice"]');
    expect(notice?.textContent).toContain('Too many sign-in tries');
    expect(notice?.textContent).toContain('the BPCO app');
    expect(notice?.getAttribute('role')).toBe('alert');
  });
});
