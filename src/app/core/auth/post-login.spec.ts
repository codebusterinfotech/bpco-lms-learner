// Unit tests for the post-login navigation rules.
import { Router } from '@angular/router';
import type { AuthService } from './auth.service';
import {
  CHOOSE_PASSWORD_PATH,
  continueAfterPasswordChoice,
  navigateAfterLogin,
  TWO_FACTOR_SETUP_URL,
} from './post-login';

describe('navigateAfterLogin', () => {
  const user = { id: 'u', email: 'e', name: 'n', avatarUrl: null, roles: [], tenantId: 't', subdomain: 's' };
  let router: { navigate: ReturnType<typeof vi.fn> };
  let replaceSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    router = { navigate: vi.fn() };
    replaceSpy = vi.fn();
    vi.stubGlobal('location', { ...window.location, replace: replaceSpy, href: '' });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('sends an admin who must set up 2FA to the security page', () => {
    navigateAfterLogin({ user, redirectTo: '/admin', twoFactorSetupRequired: true }, router as unknown as Router);
    expect(replaceSpy).toHaveBeenCalledWith(TWO_FACTOR_SETUP_URL);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('opens the admin app with a full-page navigation', () => {
    navigateAfterLogin({ user, redirectTo: '/admin' }, router as unknown as Router);
    expect(window.location.href).toBe('/admin');
  });

  it('routes learners inside the SPA, replacing the login URL', () => {
    navigateAfterLogin({ user, redirectTo: '/' }, router as unknown as Router);
    expect(router.navigate).toHaveBeenCalledWith(['/'], { replaceUrl: true });
  });

  it('sends someone with an admin-set password to "choose your own" before anything else (BP-1.3)', () => {
    navigateAfterLogin(
      { user, redirectTo: '/admin', passwordChangeRequired: true, twoFactorSetupRequired: true },
      router as unknown as Router,
    );
    expect(router.navigate).toHaveBeenCalledWith([CHOOSE_PASSWORD_PATH], { replaceUrl: true });
    expect(replaceSpy).not.toHaveBeenCalled();
  });

  describe('continueAfterPasswordChoice', () => {
    const authWith = (roles: string[], twoFactorSetupRequired = false) =>
      ({
        currentUser: () => ({ ...user, roles }),
        me: () => ({ twoFactorSetupRequired, passwordChangeRequired: false }),
      }) as unknown as AuthService;

    it('a learner goes home', () => {
      continueAfterPasswordChoice(authWith(['learner']), router as unknown as Router);
      expect(router.navigate).toHaveBeenCalledWith(['/'], { replaceUrl: true });
    });

    it('an admin goes to the admin app', () => {
      continueAfterPasswordChoice(authWith(['tenant_admin', 'learner']), router as unknown as Router);
      expect(replaceSpy).toHaveBeenCalledWith('/admin');
    });

    it('an admin whose workspace requires 2FA goes to set it up next', () => {
      continueAfterPasswordChoice(authWith(['tenant_admin'], true), router as unknown as Router);
      expect(replaceSpy).toHaveBeenCalledWith(TWO_FACTOR_SETUP_URL);
    });
  });

  it('ignores a redirect target that is not on the list (GL-22)', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/admin/../../x', '/adminx', 'javascript:alert(1)']) {
      router.navigate.mockClear();
      navigateAfterLogin({ user, redirectTo: bad }, router as unknown as Router);
      expect(router.navigate).toHaveBeenCalledWith(['/'], { replaceUrl: true });
    }
  });
});
