// Unit tests for renew-and-retry (BP-1.4, GL-44).
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';
import { refreshInterceptor } from './refresh.interceptor';

describe('refreshInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  const user = { id: 'u1', email: 'a@b.test', name: 'A', avatarUrl: null, roles: ['learner'], tenantId: 't1', subdomain: 'acme' };
  const expired = { status: 401, statusText: 'Unauthorized' };
  /** Lets the renewal (several promise steps) finish before checking for the retry. */
  const settle = () => new Promise((r) => setTimeout(r, 0));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([refreshInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('renews once and repeats the request when the token expired', async () => {
    const pending = firstValueFrom(http.get('/api/v1/courses'));
    backend.expectOne('/api/v1/courses').flush({ code: 'AUTH_TOKEN_EXPIRED' }, expired);
    backend.expectOne('/api/v1/auth/refresh').flush({ user });
    await settle();
    backend.expectOne('/api/v1/courses').flush({ items: [] });
    expect(await pending).toEqual({ items: [] });
  });

  it('many requests failing together share one renewal', async () => {
    const a = firstValueFrom(http.get('/api/v1/a'));
    const b = firstValueFrom(http.get('/api/v1/b'));
    backend.expectOne('/api/v1/a').flush({ code: 'AUTH_REQUIRED' }, expired);
    backend.expectOne('/api/v1/b').flush({ code: 'AUTH_TOKEN_EXPIRED' }, expired);
    backend.expectOne('/api/v1/auth/refresh').flush({ user }); // exactly one
    await settle();
    backend.expectOne('/api/v1/a').flush('A');
    backend.expectOne('/api/v1/b').flush('B');
    expect([await a, await b]).toEqual(['A', 'B']);
  });

  it('when renewal fails, the original 401 goes on (to the sign-in redirect)', async () => {
    const pending = firstValueFrom(http.get('/api/v1/courses'));
    backend.expectOne('/api/v1/courses').flush({ code: 'AUTH_TOKEN_EXPIRED' }, expired);
    backend.expectOne('/api/v1/auth/refresh').flush({ code: 'AUTH_TOKEN_REVOKED' }, expired);
    await expect(pending).rejects.toMatchObject({ status: 401, error: { code: 'AUTH_TOKEN_EXPIRED' } });
  });

  it('does not renew for auth endpoints or a session that was ended', async () => {
    const login = firstValueFrom(http.post('/api/v1/auth/login', {}));
    backend.expectOne('/api/v1/auth/login').flush({ code: 'AUTH_INVALID_CREDENTIALS' }, expired);
    await expect(login).rejects.toMatchObject({ status: 401 });

    const revoked = firstValueFrom(http.get('/api/v1/courses'));
    backend.expectOne('/api/v1/courses').flush({ code: 'AUTH_TOKEN_REVOKED' }, expired);
    await expect(revoked).rejects.toMatchObject({ status: 401 });
    backend.expectNone('/api/v1/auth/refresh');
  });

  it('sends keepSignedIn with the sign-in', async () => {
    const auth = TestBed.inject(AuthService);
    const pending = auth.login('a@b.test', 'pw', false);
    const req = backend.expectOne('/api/v1/auth/login');
    expect(req.request.body).toEqual({ email: 'a@b.test', password: 'pw', keepSignedIn: false });
    req.flush({ twoFactorRequired: true, challengeToken: 'c', expiresInSec: 300 });
    await pending;
  });
});
