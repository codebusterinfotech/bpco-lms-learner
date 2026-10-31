// "Already signed in → skip the sign-in page" (user 2026-10-30).
import { TestBed } from '@angular/core/testing';
import { convertToParamMap, Router, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { guestGuard } from './auth.guard';

describe('guestGuard', () => {
  const auth = { isAuthenticated: true };

  const run = (query: Record<string, string> = {}) =>
    TestBed.runInInjectionContext(() =>
      guestGuard({ queryParamMap: convertToParamMap(query) } as never, {} as never),
    );

  beforeEach(() => {
    auth.isAuthenticated = true;
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
  });

  it('a typed /login with a live session goes home', () => {
    const res = run();
    expect(res instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(res as UrlTree)).toBe('/');
  });

  it('a signed-out visitor sees the form', () => {
    auth.isAuthenticated = false;
    expect(run()).toBe(true);
  });

  it('an in-app navigation passes, so signing out still reaches /login', () => {
    vi.spyOn(TestBed.inject(Router), 'currentNavigation').mockReturnValue({ previousNavigation: {} } as never);
    expect(run()).toBe(true);
  });

  it('a Google error or a 2FA step stays on the page', () => {
    expect(run({ error: 'AUTH_GOOGLE_EMAIL_NOT_FOUND' })).toBe(true);
    expect(run({ twofa: 'ch1' })).toBe(true);
  });
});
