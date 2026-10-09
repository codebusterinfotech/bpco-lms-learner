// src/app/core/invites/invites.models.ts
// Shapes for the unauthenticated Accept-Invite flow (Module 2 api-spec §4-5).
import type { LearnerRole, MeTenant, MeUser } from '../auth/auth.models';

/** The invite preview returned by GET /invites/{token}. */
export interface InvitePreview {
  email: string;
  userName: string;
  expiresAt: string;
  invitedBy: { name: string };
  rolesToAssign: (LearnerRole | string)[];
  /** The person already has an ElevityHub login: accept with that password (DEC-23). */
  existingAccount?: boolean;
}

/** Tenant identity carried on the pre-auth invite screen. */
export interface InviteTenantPreview {
  name: string;
  subdomain: string;
  primaryColor: string | null;
}

/** GET /invites/{token} success body. */
export interface InvitePreviewResponse {
  invite: InvitePreview;
  tenant: InviteTenantPreview;
}

/**
 * POST /invites/{token}/accept success body — same shape as GET /me's user +
 * tenant (cookies are set via Set-Cookie on the response). Normalized on the
 * way in so the auto-login uses the canonical user/tenant.
 */
export interface AcceptInviteResponse {
  user: MeUser;
  tenant: MeTenant;
  /** Where to go next, as after a sign-in ('/' or '/admin'; GL-19). */
  redirectTo: string;
  twoFactorSetupRequired?: boolean;
  passwordChangeRequired?: boolean;
}

/** The four token error codes the accept-invite screens branch on. */
export type InviteErrorCode =
  | 'INVITE_TOKEN_INVALID'
  | 'INVITE_TOKEN_EXPIRED'
  | 'INVITE_TOKEN_USED'
  | 'INVITE_TOKEN_INVALIDATED'
  | 'INVITE_EMAIL_TAKEN';
