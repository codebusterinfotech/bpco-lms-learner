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
import { matchLearner } from './learner-mock';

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
  // Module 2 profile fields (optional; drive the My Profile screen).
  mobile?: string | null;
  employeeId?: string | null;
  designation?: string | null;
  department?: { id: string; name: string } | null;
  createdAt?: string;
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
      { id: 'u-alice', email: 'alice@acme.test', password: 'Test1234', name: 'Alice Learner', status: 'active', roles: ['instructor', 'learner'], mobile: '+91 98765 43210', employeeId: 'EMP-1024', designation: 'Senior Engineer', department: { id: 'd-eng', name: 'Engineering' }, createdAt: '2024-01-15T09:00:00.000Z' },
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
      { id: 'u-gwen', email: 'gwen@globex.test', password: 'Test1234', name: 'Gwen Globex', status: 'active', roles: ['learner'], employeeId: 'GX-2210', designation: 'Analyst', department: { id: 'd-fin', name: 'Finance' }, createdAt: '2024-03-02T09:00:00.000Z' },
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
/** Module 2 `user` block (GET/PATCH /me + accept). */
function userProfile(u: MockUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    mobile: u.mobile ?? null,
    employeeId: u.employeeId ?? null,
    designation: u.designation ?? null,
    department: u.department ?? null,
    roles: u.roles,
    status: u.status === 'locked' ? 'locked' : 'active',
    avatarUrl: null,
    createdAt: u.createdAt ?? '2024-01-15T09:00:00.000Z',
  };
}
/** GET /me — Module 2 wrapped shape { user, tenant, unreadNotificationCount }. */
function mePayload(u: MockUser, t: MockTenant) {
  return {
    user: userProfile(u),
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

/** Map a fixture invite token to its error (null → treat as a valid invite). */
function inviteTokenError(token: string): { status: number; code: string; message: string } | null {
  switch (token) {
    case 'expired':
      return { status: 410, code: 'INVITE_TOKEN_EXPIRED', message: 'This invite has expired.' };
    case 'used':
      return { status: 410, code: 'INVITE_TOKEN_USED', message: 'This invite has already been used.' };
    case 'invalidated':
      return { status: 410, code: 'INVITE_TOKEN_INVALIDATED', message: 'This invite link is no longer valid.' };
    case 'taken':
      return { status: 422, code: 'INVITE_EMAIL_TAKEN', message: 'This email is already in use.' };
    case '':
    case 'invalid':
      return { status: 404, code: 'INVITE_TOKEN_INVALID', message: 'Invalid invite link.' };
    default:
      return null;
  }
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

  // --- Module 4 learner runtime mock (/learner/*) --------------------------
  // Dispatched BEFORE the auth routes; returns null for non-learner paths so the
  // auth mock below still handles /auth/*, /me, /invites/*, etc.
  // NOTE: read the query off `urlWithParams`, not `url` — Angular keeps
  // HttpParams out of `req.url` until the request hits the backend, so `req.url`
  // never carries a query string here. Using `url` silently dropped every query
  // param (course_id, status, home limits, …) before it reached the mock.
  const urlWithParams = req.urlWithParams;
  const learnerQuery = urlWithParams.includes('?')
    ? urlWithParams.slice(urlWithParams.indexOf('?') + 1)
    : '';
  // Resolve the signed-in user so per-user routes (e.g. notifications) can scope
  // their fixtures — the demo notifications belong to the primary demo learner.
  const learnerSession = resolveSession(readCookie(SESSION_COOKIE), sub);
  const learnerResult = matchLearner(
    path,
    req.method,
    req.body,
    new URLSearchParams(learnerQuery),
    learnerSession?.user.id,
  );
  if (learnerResult) return learnerResult;

  // --- POST /auth/login (tenant subdomain) ---------------------------------
  if (path === '/auth/login' && req.method === 'POST') {
    if (!tenant) return fail(404, 'TENANT_NOT_FOUND', 'Workspace not found.');
    const u = tenant.users.find((x) => x.email.toLowerCase() === (body['email'] ?? '').toLowerCase());
    if (!u || u.password !== body['password'])
      return fail(401, 'AUTH_INVALID_CREDENTIALS', 'Invalid email or password. If you usually sign in with Google, use Continue with Google.');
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
      return fail(401, 'AUTH_INVALID_CREDENTIALS', 'Invalid email or password. If you usually sign in with Google, use Continue with Google.');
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

  // --- GET /auth/my-workspaces (BP-2.3) -------------------------------------
  // Mock mode keeps one workspace per session, so "Switch workspace" stays hidden
  // (the real-API suite covers switching).
  if (path === '/auth/my-workspaces' && req.method === 'GET') {
    if (!learnerSession || !tenant) return fail(401, 'AUTH_UNAUTHENTICATED', 'Not signed in.');
    return ok({
      workspaces: [
        {
          tenantId: tenant.id,
          subdomain: tenant.subdomain,
          tenantName: tenant.name,
          tenantLogoUrl: tenant.logoUrl,
          primaryColor: tenant.primaryColor,
          status: 'active',
          current: true,
        },
      ],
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

  // --- PATCH /me (Module 2 — update name/mobile) ---------------------------
  if (path === '/me' && req.method === 'PATCH') {
    const resolved = resolveSession(readCookie(SESSION_COOKIE), sub);
    if (!resolved) return fail(401, 'AUTH_REQUIRED', 'No session.');
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const fieldErrors: Record<string, string> = {};
    if ('name' in raw) {
      const name = typeof raw['name'] === 'string' ? (raw['name'] as string) : '';
      if (!name.trim()) fieldErrors['name'] = 'Name is required.';
      else if (name.length > 255) fieldErrors['name'] = 'Name is too long.';
    }
    if ('mobile' in raw && raw['mobile'] !== null && raw['mobile'] !== '') {
      const mobile = String(raw['mobile']);
      if (!/^\+?[\d\s-]{7,20}$/.test(mobile)) fieldErrors['mobile'] = 'Mobile number is invalid.';
    }
    if (Object.keys(fieldErrors).length) return fail(400, 'VALIDATION_ERROR', 'Validation failed.', { fieldErrors });
    if ('name' in raw) resolved.user.name = String(raw['name']).trim();
    if ('mobile' in raw) resolved.user.mobile = raw['mobile'] ? String(raw['mobile']).trim() : null;
    return ok({ user: userProfile(resolved.user) });
  }

  // --- POST /me/change-password (Module 2) ---------------------------------
  if (path === '/me/change-password' && req.method === 'POST') {
    const resolved = resolveSession(readCookie(SESSION_COOKIE), sub);
    if (!resolved) return fail(401, 'AUTH_REQUIRED', 'No session.');
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const current = String(raw['currentPassword'] ?? '');
    const next = String(raw['newPassword'] ?? '');
    if (current !== resolved.user.password)
      return fail(401, 'AUTH_INVALID_CREDENTIALS', 'Current password is incorrect.');
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/[0-9]/.test(next))
      return fail(400, 'VALIDATION_ERROR', 'Password does not meet requirements.', {
        fieldErrors: { newPassword: 'Password must be at least 8 characters and include a letter and a number.' },
      });
    // Update password; the CURRENT session cookie stays valid (not cleared) —
    // only "other devices" are revoked (reported via otherSessionsRevoked).
    resolved.user.password = next;
    return ok({ passwordChangedAt: new Date().toISOString(), otherSessionsRevoked: 2 });
  }

  // --- GET/POST /invites/{token} (Module 2 — UNAUTHENTICATED) --------------
  const inviteMatch = path.match(/^\/invites\/([^/]+)(\/accept)?$/);
  if (inviteMatch) {
    const token = decodeURIComponent(inviteMatch[1] ?? '');
    const isAccept = Boolean(inviteMatch[2]);
    const tokenError = inviteTokenError(token);
    if (tokenError) return fail(tokenError.status, tokenError.code, tokenError.message);
    // Invite is tenant-scoped by subdomain; fall back to acme on the central origin.
    const inviteTenant = tenant ?? tenantBySubdomain('acme');
    if (!inviteTenant) return fail(404, 'INVITE_TOKEN_INVALID', 'Invalid invite link.');
    const inviteEmail = `newjoiner@${inviteTenant.subdomain}.test`;

    if (!isAccept && req.method === 'GET') {
      return ok({
        invite: {
          email: inviteEmail,
          userName: 'John Newjoiner',
          expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
          invitedBy: { name: 'Priya Vora' },
          rolesToAssign: ['instructor', 'learner'],
        },
        tenant: {
          name: inviteTenant.name,
          subdomain: inviteTenant.subdomain,
          primaryColor: inviteTenant.primaryColor,
        },
      });
    }

    if (isAccept && req.method === 'POST') {
      const raw = (req.body ?? {}) as Record<string, unknown>;
      const pw = String(raw['password'] ?? '');
      if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw))
        return fail(400, 'VALIDATION_ERROR', 'Password does not meet requirements.', {
          fieldErrors: { password: 'Password does not meet requirements.' },
        });
      // SEC56: a person who already has 2FA on gets the code step first, as at sign-in.
      if (token === 'tfa-existing') return ok({ twoFactorRequired: true, challengeToken: 'mock-invite-challenge', expiresInSec: 300 });
      // Find-or-create the invited user in this tenant, then start a session.
      let invited = inviteTenant.users.find((x) => x.id === 'u-invited');
      if (!invited) {
        invited = {
          id: 'u-invited',
          email: inviteEmail,
          password: pw,
          name: 'John Newjoiner',
          status: 'active',
          roles: ['instructor', 'learner'],
          mobile: null,
          employeeId: null,
          designation: null,
          department: null,
          createdAt: new Date().toISOString(),
        };
        inviteTenant.users.push(invited);
      } else {
        invited.password = pw;
        invited.status = 'active';
      }
      setCookie(SESSION_COOKIE, `${inviteTenant.subdomain}:${invited.id}`);
      return ok({
        user: userProfile(invited),
        tenant: {
          id: inviteTenant.id,
          name: inviteTenant.name,
          subdomain: inviteTenant.subdomain,
          primaryColor: inviteTenant.primaryColor,
        },
      });
    }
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
