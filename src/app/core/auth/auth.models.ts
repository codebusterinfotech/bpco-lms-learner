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
}

/** POST /auth/central-login — single-tenant match (api-spec.md §6). */
export interface CentralLoginSingle {
  multiTenant: false;
  exchangeToken: string; // 30-sec TTL, single-use
  subdomain: string;
  tenantName: string;
  tenantLogoUrl: string | null;
}

/** POST /auth/central-login — multiple matches (api-spec.md §6). */
export interface CentralLoginMulti {
  multiTenant: true;
  pickerToken: string; // 5-min TTL, single-use
  tenants: TenantOption[];
}

export type CentralLoginResponse = CentralLoginSingle | CentralLoginMulti;

/** POST /auth/workspace-picker response (api-spec.md §7). */
export interface WorkspacePickerResponse {
  exchangeToken: string; // 30-sec TTL, single-use
  subdomain: string;
}

/** GET /me — full current-user profile + tenant + derived permissions (api-spec.md §11). */
export interface MeResponse {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  designation: string | null;
  employeeId: string | null;
  joiningDate: string | null;
  departmentId: string | null;
  departmentName: string | null;
  managerId: string | null;
  managerName: string | null;
  roles: string[];
  tenantId: string;
  tenant: {
    id: string;
    name: string;
    subdomain: string;
    logoUrl: string | null;
    primaryColor: string;
    kind: string;
    status: string;
  };
  permissions: {
    canManageUsers: boolean;
    canManageCourses: boolean;
    canManageBilling: boolean;
    canViewReports: boolean;
  };
  unreadNotificationCount: number;
}
