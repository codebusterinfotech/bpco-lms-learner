// Unit tests for the post-login navigation rules.
import { Router } from '@angular/router';
import { navigateAfterLogin, TWO_FACTOR_SETUP_URL } from './post-login';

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
});
