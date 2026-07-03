// src/app/core/api/mock/mock-api.interceptor.ts
// -----------------------------------------------------------------------------
// DEV-ONLY mock backend for the Module 1 auth endpoints. Registered LAST in the
// interceptor chain and ONLY when environment.enableMockApi is true (dev), so it
// short-circuits /api/v1/* requests with canned responses while the real
// TokenInterceptor/ErrorInterceptor still wrap it (401s still trigger the global
// redirect). Inert in staging/production (flag is false there).
//
// It lets the seven auth screens be exercised without the ../elevity-hub-api
// backend running. Fixtures mirror learner-ui-packet/qa-checklist.md "Setup".
//
// Session is simulated with a NON-httpOnly cookie scoped to the current host —
// which conveniently mirrors real per-subdomain cookie scoping on *.localtest.me
// (a cookie set on acme.localtest.me is not sent to globex.localtest.me).
// Exchange/picker tokens are self-describing (base64 payload) so they survive the
// cross-origin central → tenant redirect without shared JS state.
// -----------------------------------------------------------------------------
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, delay, mergeMap, of, throwError, timer } from 'rxjs';
import { TenantContextService } from '../../tenant/tenant-context.service';
import type { ApiErrorBody } from '../api-error';

type LockReason = 'failed_logins' | 'admin_action';
interface MockUser {
  id: string;
  email: string;
  password: string;
  name: string;
  status: 'active' | 'deactivated' | 'locked';
  lockReason?: LockReason;
  lockedUntilMinutes?: number; // minutes from "now" when locked via failed_logins
  roles: string[];
}
interface MockTenant {
  id: string;
  subdomain: string;
  name: string;
  primaryColor: string;
  logoUrl: string | null;
  users: MockUser[];
}

const TENANTS: MockTenant[] = [
  {
    id: 't-acme',
    subdomain: 'acme',
    name: 'Acme Corp',
    primaryColor: '#EA580C',
    logoUrl: null,
    users: [
      { id: 'u-alice', email: 'alice@acme.test', password: 'Test1234', name: 'Alice Learner', status: 'active', roles: ['learner'] },
      { id: 'u-single', email: 'single@acme.test', password: 'Test1234', name: 'Sam Single', status: 'active', roles: ['learner'] },
      { id: 'u-bob', email: 'bob@both.test', password: 'Test1234', name: 'Bob Both', status: 'active', roles: ['learner'] },
      { id: 'u-locked', email: 'locked@acme.test', password: 'Test1234', name: 'Lonnie Locked', status: 'locked', lockReason: 'failed_logins', lockedUntilMinutes: 15, roles: ['learner'] },
      { id: 'u-adminlock', email: 'adminlocked@acme.test', password: 'Test1234', name: 'Adam Adminlocked', status: 'locked', lockReason: 'admin_action', roles: ['learner'] },
      { id: 'u-off', email: 'off@acme.test', password: 'Test1234', name: 'Deb Deactivated', status: 'deactivated', roles: ['learner'] },
    ],
  },
  {
    id: 't-globex',
    subdomain: 'globex',
    name: 'Globex Industries',
    primaryColor: '#3B82F6',
    logoUrl: null,
    users: [
      { id: 'u-gwen', email: 'gwen@globex.test', password: 'Test1234', name: 'Gwen Globex', status: 'active', roles: ['learner'] },
      { id: 'u-bob-g', email: 'bob@both.test', password: 'Test1234', name: 'Bob Both', status: 'active', roles: ['learner'] },
    ],
  },
  {
    // Vivid purple, maximally distinct from the Elevity orange baseline — used to
    // make the pre-/me brand flash on login obvious in tests.
    id: 't-initech',
    subdomain: 'initech',
    name: 'Initech',
    primaryColor: '#7C3AED',
    logoUrl: null,
    users: [
      { id: 'u-peter', email: 'peter@initech.test', password: 'Test1234', name: 'Peter Gibbons', status: 'active', roles: ['learner'] },
    ],
  },
];

const SESSION_COOKIE = 'mock_session';
const EXCHANGE_TTL_MS = 30_000;
const PICKER_TTL_MS = 5 * 60_000;

function tenantBySubdomain(sub: string | null): MockTenant | undefined {
  return TENANTS.find((t) => t.subdomain === sub);
}
function b64encode(obj: unknown): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
}
function b64decode<T>(s: string): T | null {
  try {
    return JSON.parse(decodeURIComponent(escape(atob(s)))) as T;
  } catch {
    return null;
  }
}
function readCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : null;
}
function setCookie(name: string, value: string): void {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; SameSite=Lax`;
}
function clearCookie(name: string): void {
  document.cookie = `${name}=; path=/; Max-Age=0; SameSite=Lax`;
}

function compactUser(u: MockUser, t: MockTenant) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    avatarUrl: null,
    roles: u.roles,
    tenantId: t.id,
    subdomain: t.subdomain,
  };
}
function mePayload(u: MockUser, t: MockTenant) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    avatarUrl: null,
    designation: 'Learner',
    employeeId: null,
    joiningDate: null,
    departmentId: null,
    departmentName: null,
    managerId: null,
    managerName: null,
    roles: u.roles,
    tenantId: t.id,
    tenant: {
      id: t.id,
      name: t.name,
      subdomain: t.subdomain,
      logoUrl: t.logoUrl,
      primaryColor: t.primaryColor,
      kind: 'paid',
      status: 'active',
    },
    permissions: {
      canManageUsers: false,
      canManageCourses: false,
      canManageBilling: false,
      canViewReports: false,
    },
    // Demo: alice has one unread notification so the bell badge shows "1".
    unreadNotificationCount: u.id === 'u-alice' ? 1 : 0,
  };
}

function ok(body: unknown, status = 200): Observable<HttpResponse<unknown>> {
  return of(new HttpResponse({ status, body })).pipe(delay(450));
}
function fail(status: number, code: string, message: string, details?: Record<string, unknown>) {
  const body: ApiErrorBody = { statusCode: status, code, message, details, requestId: 'mock-req' };
  // NOTE: delay() only time-shifts `next` notifications, not errors — so a bare
  // throwError().pipe(delay()) would emit synchronously. Delay via a timer, then
  // switch to the error, to give error responses the same latency as successes.
  return timer(450).pipe(
    mergeMap(() => throwError(() => new HttpErrorResponse({ status, error: body }))),
  );
}

export const mockApiInterceptor: HttpInterceptorFn = (req, next) => {
  const tenantCtx = inject(TenantContextService);
  const url = req.url;
  if (!url.includes('/api/v1/')) return next(req);

  const path = url.slice(url.indexOf('/api/v1/') + '/api/v1'.length).split('?')[0];
  const body = (req.body ?? {}) as Record<string, string>;
  const sub = tenantCtx.subdomain;
  const tenant = tenantBySubdomain(sub);

  // --- POST /auth/login (tenant subdomain) ---------------------------------
  if (path === '/auth/login' && req.method === 'POST') {
    if (!tenant) return fail(404, 'TENANT_NOT_FOUND', 'Workspace not found.');
    const u = tenant.users.find((x) => x.email.toLowerCase() === (body['email'] ?? '').toLowerCase());
    if (!u || u.password !== body['password'])
      return fail(401, 'AUTH_INVALID_CREDENTIALS', 'Invalid email or password.');
    if (u.status === 'deactivated')
      return fail(403, 'AUTH_ACCOUNT_DEACTIVATED', 'Account deactivated.');
    if (u.status === 'locked') {
      const details: Record<string, unknown> = { lockReason: u.lockReason };
      if (u.lockReason === 'failed_logins')
        details['lockedUntil'] = new Date(Date.now() + (u.lockedUntilMinutes ?? 15) * 60_000).toISOString();
      return fail(403, 'AUTH_ACCOUNT_LOCKED', 'Account locked.', details);
    }
    setCookie(SESSION_COOKIE, `${tenant.subdomain}:${u.id}`);
    return ok({ user: compactUser(u, tenant), redirectTo: '/' });
  }

  // --- POST /auth/central-login (central origin) ---------------------------
  if (path === '/auth/central-login' && req.method === 'POST') {
    const email = (body['email'] ?? '').toLowerCase();
    const matches: { tenant: MockTenant; user: MockUser }[] = [];
    for (const t of TENANTS) {
      const u = t.users.find((x) => x.email.toLowerCase() === email);
      if (u && u.password === body['password'] && u.status === 'active') matches.push({ tenant: t, user: u });
    }
    if (matches.length === 0)
      return fail(401, 'AUTH_INVALID_CREDENTIALS', 'Invalid email or password.');
    if (matches.length === 1) {
      const { tenant: t, user: u } = matches[0];
      const exchangeToken = b64encode({ k: 'exch', userId: u.id, sub: t.subdomain, iat: Date.now() });
      return ok({ multiTenant: false, exchangeToken, subdomain: t.subdomain, tenantName: t.name, tenantLogoUrl: t.logoUrl });
    }
    const pickerToken = b64encode({ k: 'picker', email, iat: Date.now() });
    return ok({
      multiTenant: true,
      pickerToken,
      tenants: matches.map((m) => ({
        tenantId: m.tenant.id,
        subdomain: m.tenant.subdomain,
        tenantName: m.tenant.name,
        tenantLogoUrl: m.tenant.logoUrl,
        primaryColor: m.tenant.primaryColor,
      })),
    });
  }

  // --- POST /auth/workspace-picker (central origin) ------------------------
  if (path === '/auth/workspace-picker' && req.method === 'POST') {
    const payload = b64decode<{ k: string; email: string; iat: number }>(body['pickerToken'] ?? '');
    if (!payload || payload.k !== 'picker' || Date.now() - payload.iat > PICKER_TTL_MS)
      return fail(401, 'AUTH_PICKER_TOKEN_INVALID', 'Picker token invalid or expired.');
    const t = TENANTS.find((x) => x.id === body['tenantId']);
    const u = t?.users.find((x) => x.email.toLowerCase() === payload.email);
    if (!t || !u) return fail(404, 'RESOURCE_NOT_FOUND', 'Workspace not found.');
    const exchangeToken = b64encode({ k: 'exch', userId: u.id, sub: t.subdomain, iat: Date.now() });
    return ok({ exchangeToken, subdomain: t.subdomain });
  }

  // --- POST /auth/exchange (tenant subdomain) ------------------------------
  if (path === '/auth/exchange' && req.method === 'POST') {
    const payload = b64decode<{ k: string; userId: string; sub: string; iat: number }>(body['exchangeToken'] ?? '');
    if (!payload || payload.k !== 'exch' || Date.now() - payload.iat > EXCHANGE_TTL_MS)
      return fail(401, 'AUTH_EXCHANGE_TOKEN_INVALID', 'Exchange token invalid or expired.');
    const t = tenantBySubdomain(payload.sub);
    const u = t?.users.find((x) => x.id === payload.userId);
    if (!t || !u) return fail(401, 'AUTH_EXCHANGE_TOKEN_INVALID', 'Exchange token invalid.');
    if (u.status === 'locked') return fail(403, 'AUTH_ACCOUNT_LOCKED', 'Account locked.', { lockReason: u.lockReason });
    setCookie(SESSION_COOKIE, `${t.subdomain}:${u.id}`);
    return ok({ user: compactUser(u, t), redirectTo: '/' });
  }

  // --- POST /auth/refresh --------------------------------------------------
  if (path === '/auth/refresh' && req.method === 'POST') {
    const session = readCookie(SESSION_COOKIE);
    const resolved = resolveSession(session, sub);
    if (!resolved) return fail(401, 'AUTH_REQUIRED', 'No session.');
    return ok({ user: compactUser(resolved.user, resolved.tenant) });
  }

  // --- POST /auth/logout ---------------------------------------------------
  if (path === '/auth/logout' && req.method === 'POST') {
    clearCookie(SESSION_COOKIE);
    return of(new HttpResponse({ status: 204 })).pipe(delay(200));
  }

  // --- GET /me -------------------------------------------------------------
  if (path === '/me' && req.method === 'GET') {
    const resolved = resolveSession(readCookie(SESSION_COOKIE), sub);
    if (!resolved) return fail(401, 'AUTH_REQUIRED', 'No session.');
    return ok(mePayload(resolved.user, resolved.tenant));
  }

  // --- POST /auth/forgot-password (always 200) -----------------------------
  if (path === '/auth/forgot-password' && req.method === 'POST') {
    return ok({ message: 'If an account exists, a reset link has been sent.' });
  }

  // --- POST /auth/reset-password -------------------------------------------
  if (path === '/auth/reset-password' && req.method === 'POST') {
    const token = body['token'] ?? '';
    if (!token || token === 'expired' || token === 'invalid')
      return fail(401, 'AUTH_RESET_TOKEN_INVALID', 'This reset link is invalid or expired.');
    const pw = body['newPassword'] ?? '';
    const rules: string[] = [];
    if (pw.length < 8) rules.push('needs_length');
    if (!/[A-Za-z]/.test(pw)) rules.push('needs_letter');
    if (!/[0-9]/.test(pw)) rules.push('needs_number');
    if (rules.length) return fail(400, 'AUTH_PASSWORD_TOO_WEAK', 'Password too weak.', { rules });
    return ok({ message: 'Password updated. Please log in with your new password.' });
  }

  // Unknown mock route → 404 so it's obvious during dev.
  return fail(404, 'RESOURCE_NOT_FOUND', `No mock for ${req.method} ${path}`);
};

/** Resolve a session cookie (`<subdomain>:<userId>`) to user+tenant, honouring the
 * current subdomain so a session cookie is only valid on its own tenant origin. */
function resolveSession(
  session: string | null,
  currentSub: string | null,
): { user: MockUser; tenant: MockTenant } | null {
  if (!session) return null;
  const [cookieSub, userId] = session.split(':');
  // Central origin (no subdomain) has no tenant session.
  if (!currentSub || cookieSub !== currentSub) return null;
  const tenant = tenantBySubdomain(cookieSub);
  const user = tenant?.users.find((u) => u.id === userId);
  return tenant && user ? { user, tenant } : null;
}
