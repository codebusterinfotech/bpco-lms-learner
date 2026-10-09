// src/app/core/auth/me-normalize.ts
// Reconcile the several documented GET /me / PATCH /me wire shapes into one
// canonical internal model. See elevity-hub-deferred-items #5: the Module 2
// learner packet wraps `{ user, tenant }`, Module 1 (and the backend UserDto)
// is flatter and splits department into id/name. We tolerate all of them here
// so no consumer has to care which envelope the backend actually sent.
import type { MeResponse, MeTenant, MeUser } from './auth.models';

/** Permissive view of whatever /me (or PATCH /me) put on the wire. */
interface RawUser {
  id?: string;
  name?: string;
  email?: string;
  mobile?: string | null;
  employeeId?: string | null;
  designation?: string | null;
  department?: { id: string; name: string } | null;
  departmentId?: string | null;
  departmentName?: string | null;
  roles?: string[];
  status?: string;
  avatarUrl?: string | null;
  createdAt?: string | null;
}

interface RawMe extends RawUser {
  user?: RawUser;
  tenant?: Partial<MeTenant>;
  tenantId?: string;
  unreadNotificationCount?: number;
  passwordChangeRequired?: boolean;
  twoFactorSetupRequired?: boolean;
  permissions?: MeResponse['permissions'];
}

/** Normalize the user block, accepting either `{ user: {...} }` or a flat user. */
export function normalizeMeUser(raw: RawMe | RawUser | null | undefined): MeUser {
  const r = (raw ?? {}) as RawMe;
  const u: RawUser = r.user ?? r;
  const department =
    u.department ??
    (u.departmentId ? { id: u.departmentId, name: u.departmentName ?? '' } : null);
  return {
    id: u.id ?? '',
    name: u.name ?? '',
    email: u.email ?? '',
    mobile: u.mobile ?? null,
    employeeId: u.employeeId ?? null,
    designation: u.designation ?? null,
    department: department ?? null,
    roles: u.roles ?? [],
    status: u.status ?? 'active',
    avatarUrl: u.avatarUrl ?? null,
    createdAt: u.createdAt ?? null,
  };
}

/** Normalize a full GET /me response into the canonical {@link MeResponse}. */
export function normalizeMe(raw: RawMe | null | undefined): MeResponse {
  const r = raw ?? {};
  const t = r.tenant ?? {};
  return {
    user: normalizeMeUser(r),
    tenant: {
      id: t.id ?? r.tenantId ?? '',
      name: t.name ?? '',
      subdomain: t.subdomain ?? '',
      primaryColor: t.primaryColor ?? null,
      logoUrl: t.logoUrl ?? null,
      kind: t.kind,
      status: t.status,
    },
    unreadNotificationCount: r.unreadNotificationCount ?? 0,
    passwordChangeRequired: !!r.passwordChangeRequired,
    twoFactorSetupRequired: !!r.twoFactorSetupRequired,
    permissions: r.permissions,
  };
}
