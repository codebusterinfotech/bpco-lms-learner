// SW1 single-workspace mode in the learner app (the build setting environment.singleWorkspace).
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { TenantContextService } from './tenant-context.service';

describe('SW1 single-workspace mode (learner app)', () => {
  let http: HttpTestingController;
  const setUp = (single: string | null) => {
    environment.singleWorkspace = single;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  };

  afterEach(() => {
    http.verify();
    environment.singleWorkspace = null;
  });

  it('SW-F04 SW1: any address is the one workspace, never the central sign-in', () => {
    setUp('bpco');
    const tenant = TestBed.inject(TenantContextService);
    expect(tenant.subdomain).toBe('bpco');
    expect(tenant.isTenant).toBe(true);
    expect(tenant.isCentral).toBe(false);
    expect(tenant.isSingleWorkspace).toBe(true);
  });

  it('SW-F05 SW1: workspace and central links stay on this site address', () => {
    setUp('bpco');
    const tenant = TestBed.inject(TenantContextService);
    const here = window.location.origin;
    expect(tenant.buildCentralUrl('/login')).toBe(`${here}/login`);
    expect(tenant.buildCentralUrl('/api/v1/auth/google/initiate?from=bpco')).toBe(`${here}/api/v1/auth/google/initiate?from=bpco`);
    expect(tenant.buildTenantUrl('other', '/auth/callback?exchange=x')).toBe(`${here}/auth/callback?exchange=x`);
  });

  it('SW-F06 SW1: the list of workspaces to switch to is empty and the API is not asked', async () => {
    setUp('bpco');
    expect(await TestBed.inject(AuthService).myWorkspaces()).toEqual([]);
    http.expectNone('/api/v1/auth/my-workspaces');
  });

  it('SW-F07 SW1: without the setting the list still comes from the API', async () => {
    setUp(null);
    expect(TestBed.inject(TenantContextService).isSingleWorkspace).toBe(false);
    const pending = TestBed.inject(AuthService).myWorkspaces();
    const list = [{ tenantId: 't1', subdomain: 'acme', name: 'Acme', current: true }];
    http.expectOne('/api/v1/auth/my-workspaces').flush({ workspaces: list });
    expect(await pending).toEqual(list);
  });
});
