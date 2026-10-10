// src/app/core/auth/auth.models.ts
// Request/response shapes for the Module 1 auth endpoints (learner-ui-packet/api-spec.md).

/** Compact user returned by login / exchange / refresh and used across the shell. */
export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  roles: string[];
  tenantId: string;
  subdomain: string;
}

/** POST /auth/login + POST /auth/exchange response (api-spec.md §4, §8). */
export interface LoginResponse {
  user: CurrentUser;
  redirectTo: string; // '/' or '/admin'
  /** Workspace requires 2FA for admins and this admin has not enrolled yet (DEC-24). */
  twoFactorSetupRequired?: boolean;
  /** Admin set a temporary password: choose your own before anything else (BP-1.3). */
  passwordChangeRequired?: boolean;
}

/** Password accepted but the login has 2FA on: finish at POST /auth/2fa/verify (DEC-24). */
export interface TwoFactorChallenge {
  twoFactorRequired: true;
  challengeToken: string;
  expiresInSec: number;
}

/** What login / exchange can return. */
export type LoginResult = LoginResponse | TwoFactorChallenge;

export function isTwoFactorChallenge(res: LoginResult): res is TwoFactorChallenge {
  return (res as TwoFactorChallenge).twoFactorRequired === true;
}

/** POST /auth/refresh response (api-spec.md §9). */
export interface RefreshResponse {
  user: CurrentUser;
}

/** One workspace option in the multi-tenant central-login response (api-spec.md §6). */
export interface TenantOption {
  tenantId: string;
  subdomain: string;
  tenantName: string;
  tenantLogoUrl: string | null;
  primaryColor: string;
  /** 'paused' = shown only to its admins, to choose a plan (BP-1.7). */
  status?: string;
}

/** POST /auth/central-login — single-tenant match (api-spec.md §6). */
export interface CentralLoginSingle {
  multiTenant: false;
  exchangeToken: string; // 30-sec TTL, single-use
  subdomain: string;
  tenantName: string;
  tenantLogoUrl: string | null;
  status?: string;
}

/** POST /auth/central-login — multiple matches (api-spec.md §6). */
export interface CentralLoginMulti {
  multiTenant: true;
  pickerToken: string; // 5-min TTL, single-use
  tenants: TenantOption[];
}

export type CentralLoginResponse = CentralLoginSingle | CentralLoginMulti;

/** GET /auth/my-workspaces (BP-2.3): the open workspaces, current one marked. */
export interface MyWorkspace extends TenantOption {
  current: boolean;
}

/** POST /auth/switch-workspace (BP-2.3): one-time link into the other workspace. */
export interface SwitchWorkspaceResponse {
  url: string;
  exchangeToken: string; // 30-sec TTL, single-use

  subdomain: string;
  tenantName: string;
}

/** POST /auth/workspace-picker response (api-spec.md §7). */
export interface WorkspacePickerResponse {
  exchangeToken: string; // 30-sec TTL, single-use
  subdomain: string;
}

/** Roles a learner-visible user can hold (Module 2 api-spec §1). */
export type LearnerRole = 'tenant_admin' | 'instructor' | 'learner';

/**
 * The `user` block of GET /me (Module 2 api-spec §1). Module 2 expanded the
 * Module 1 shape with `mobile`, `department` (object), `status`, `createdAt`.
 * `manager` / `isDepartmentHead` are intentionally NOT surfaced in learner P1.
 */
export interface MeUser {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  employeeId: string | null;
  designation: string | null;
  department: { id: string; name: string } | null;
  roles: string[];
  status: string; // 'active' | 'locked' (never pending/deactivated for an auth'd user)
  avatarUrl: string | null;
  createdAt: string | null;
}

/** The `tenant` block of GET /me — brand identity for the authenticated shell. */
export interface MeTenant {
  id: string;
  name: string;
  subdomain: string;
  primaryColor: string | null;
  logoUrl?: string | null;
  kind?: string;
  status?: string;
}

/**
 * GET /me — canonical (normalized) profile the app holds in state.
 *
 * The wire shape differs across the Module 1/Module 2/backend specs (flat vs
 * `{ user, tenant }`); `normalizeMe()` reconciles whatever the backend actually
 * returns into this one internal shape, so every consumer reads `me.user.*` /
 * `me.tenant.*` regardless of the raw envelope. `permissions` is Module-1-only
 * and optional in Module 2.
 */
export interface MeResponse {
  user: MeUser;
  tenant: MeTenant;
  unreadNotificationCount: number;
  /** Admin set a temporary password: choose your own before anything else (BP-1.3). */
  passwordChangeRequired?: boolean;
  /** Workspace requires 2FA for admins and this admin has not enrolled yet (DEC-24). */
  twoFactorSetupRequired?: boolean;
  permissions?: {
    canManageUsers: boolean;
    canManageCourses: boolean;
    canManageBilling: boolean;
    canViewReports: boolean;
  };
}
