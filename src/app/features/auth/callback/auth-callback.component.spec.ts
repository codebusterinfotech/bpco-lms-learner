// SW17: the page that redeems the one-time sign-in code, with and without the SSO setting.
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContextService } from '../../../core/tenant/tenant-context.service';
import { AuthCallbackComponent } from './auth-callback.component';

describe('SW17 sign-in callback page (learner app)', () => {
  const auth = { isAuthenticated: false, exchange: vi.fn() };
  const router = { navigate: vi.fn(async () => true) };
  const toast = { add: vi.fn() };

  const refuse = (status: number, code: string) =>
    new HttpErrorResponse({ status, error: { statusCode: status, code, message: 'refused' } });

  const open = async (query: Record<string, string>, sso: boolean) => {
    environment.ssoOnly = sso;
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
        { provide: MessageService, useValue: toast },
        { provide: TenantContextService, useValue: { subdomain: 'bpco', buildCentralUrl: (p: string) => p } },
      ],
    });
    const fixture = TestBed.createComponent(AuthCallbackComponent);
    await fixture.componentInstance.ngOnInit();
  };

  beforeEach(() => {
    auth.isAuthenticated = false;
    auth.exchange.mockReset();
    router.navigate.mockClear();
    toast.add.mockClear();
  });

  afterEach(() => {
    environment.ssoOnly = false;
  });

  it('SSO-F30 SW17: a good code signs the person in and opens the home page', async () => {
    auth.exchange.mockResolvedValue({ user: { id: 'u1', roles: ['learner'] }, redirectTo: '/', passwordChangeRequired: false });
    await open({ exchange: 'good' }, true);
    expect(auth.exchange).toHaveBeenCalledWith('good');
    expect(router.navigate).toHaveBeenCalledWith(['/'], { replaceUrl: true });
  });

  it('SSO-F31 SW17: an ended or used code goes to the signed-out page with the "link" reason and no toast', async () => {
    auth.exchange.mockRejectedValue(refuse(401, 'AUTH_EXCHANGE_TOKEN_INVALID'));
    await open({ exchange: 'old' }, true);
    expect(router.navigate).toHaveBeenCalledWith(['/signed-out'], { queryParams: { reason: 'link' }, replaceUrl: true });
    expect(toast.add).not.toHaveBeenCalled();
  });

  it('SSO-F32 SW17: a person who is switched off goes to the signed-out page with the "blocked" reason', async () => {
    auth.exchange.mockRejectedValue(refuse(403, 'AUTH_ACCOUNT_DEACTIVATED'));
    await open({ exchange: 'x' }, true);
    expect(router.navigate).toHaveBeenCalledWith(['/signed-out'], { queryParams: { reason: 'blocked' }, replaceUrl: true });
  });

  it('SSO-F33 SW17: an account with two-step sign-in goes to the signed-out page with the "admin" reason', async () => {
    auth.exchange.mockResolvedValue({ twoFactorRequired: true, challengeToken: 'ch1' });
    await open({ exchange: 'x' }, true);
    expect(router.navigate).toHaveBeenCalledWith(['/signed-out'], { queryParams: { reason: 'admin' }, replaceUrl: true });
  });

  it('SSO-F34 SW17: the address without a code opens the signed-out page, or home for a signed-in person', async () => {
    await open({}, true);
    expect(auth.exchange).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/signed-out'], { replaceUrl: true });
    TestBed.resetTestingModule();
    router.navigate.mockClear();
    auth.isAuthenticated = true;
    await open({}, true);
    expect(router.navigate).toHaveBeenCalledWith(['/'], { replaceUrl: true });
  });

  it('SSO-F35 SW17: with the setting off the page works as before (sign-in page, two-step step, toast)', async () => {
    await open({}, false);
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
    TestBed.resetTestingModule();
    router.navigate.mockClear();
    auth.exchange.mockResolvedValue({ twoFactorRequired: true, challengeToken: 'ch1' });
    await open({ exchange: 'x' }, false);
    expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { twofa: 'ch1' }, replaceUrl: true });
    TestBed.resetTestingModule();
    router.navigate.mockClear();
    auth.exchange.mockRejectedValue(refuse(403, 'AUTH_ACCOUNT_LOCKED'));
    await open({ exchange: 'x' }, false);
    expect(toast.add).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });
});
