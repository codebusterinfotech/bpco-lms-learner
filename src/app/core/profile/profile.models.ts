// src/app/core/profile/profile.models.ts
// DTOs + role display helpers for the Module 2 profile screens (My Profile,
// Change Password). Response shapes live in auth.models (MeUser/MeResponse).
import type { LearnerRole } from '../auth/auth.models';

/** PATCH /me body — learner may only edit name + mobile (api-spec §2). Diffed. */
export interface UpdateMeDto {
  name?: string;
  mobile?: string | null;
}

/** POST /me/change-password body (api-spec §3). confirm is client-only. */
export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
}

/**
 * Normalized change-password result. The learner packet returns
 * `{ passwordChangedAt, otherSessionsRevoked }`; the backend returns 204 (no
 * body). `otherSessionsRevoked` is null when the backend didn't tell us — the
 * UI then defaults to the "signed out from other devices" copy, since the
 * backend always revokes other sessions on success.
 */
export interface ChangePasswordResult {
  passwordChangedAt: string | null;
  otherSessionsRevoked: number | null;
}

const ROLE_LABELS: Record<string, string> = {
  tenant_admin: 'Workspace Admin',
  manager: 'Manager',
  instructor: 'Instructor',
  learner: 'Learner',
};

/** Human label for a role key ('instructor' → 'Instructor'). */
export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

/** Modifier class for a role pill so admin/instructor get their brand tints. */
export function rolePillModifier(role: string): 'admin' | 'instructor' | 'default' {
  if (role === 'tenant_admin') return 'admin';
  if (role === 'instructor') return 'instructor';
  return 'default';
}

/** Order roles so the most privileged pill renders first (admin → learner). */
const ROLE_RANK: Record<LearnerRole | string, number> = {
  tenant_admin: 0,
  manager: 1,
  instructor: 2,
  learner: 3,
};

export function sortRoles(roles: string[]): string[] {
  return [...roles].sort((a, b) => (ROLE_RANK[a] ?? 99) - (ROLE_RANK[b] ?? 99));
}
