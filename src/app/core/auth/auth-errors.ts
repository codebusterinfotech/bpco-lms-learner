// src/app/core/auth/auth-errors.ts
// User-facing message maps for the Module 1 auth error codes
// (api-spec.md §3, §5, flows.md Flow 2/3, implementation-notes.md §6/§7).
// Keeping these in one place keeps the login / callback / picker / reset screens
// consistent and easy to audit against the spec.
import type { ApiErrorBody } from '../api/api-error';

/** Google OAuth failure codes surfaced via `/login?error=<code>` (api-spec.md §5). */
export const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  AUTH_GOOGLE_STATE_INVALID: 'Sign-in failed (security check). Please try again.',
  AUTH_GOOGLE_EMAIL_NOT_FOUND:
    'No ElevityHub account for this Google email. Ask your company admin to add you.',
  // "Password only" workspace (DEC-26, BP-2.4)
  AUTH_PASSWORD_REQUIRED: 'Your company asks for your email and password. Please sign in with them.',
  AUTH_GOOGLE_EMAIL_MISMATCH:
    "Your Google account doesn't match this workspace's record. Please sign in with your original method.",
  AUTH_ACCOUNT_LOCKED: 'Your account is locked. Contact your administrator.',
  AUTH_GOOGLE_FAILED: 'Google sign-in failed. Please try again.',
  AUTH_GOOGLE_EMAIL_UNVERIFIED:
    "Google hasn't verified this email address yet. Verify it with Google, or sign in with your password.",
  // Workspace status (BP-1.7)
  TENANT_PAUSED: 'This workspace is paused. Please contact your company admin.',
  TENANT_SUSPENDED: 'This workspace is suspended. Contact ElevityHub support.',
};

/** Map a `?error=` code to a message, defaulting for unknown codes. Null-safe. */
export function googleErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return GOOGLE_ERROR_MESSAGES[code] ?? 'Sign-in failed. Please try again.';
}

/** Result of interpreting an AUTH_ACCOUNT_LOCKED error (flows.md Flow 2). */
export interface LockDisplay {
  message: string;
  /** Show a "Reset my password" CTA — only failed-login locks clear on reset. */
  showResetCta: boolean;
}

/**
 * Branch the locked-account display on `details.lockReason` + `lockedUntil`.
 * - failed_logins → temporary; surface the unlock time + a password-reset CTA.
 * - admin_action  → contact the administrator; a reset does NOT unlock it.
 */
export function describeLock(details: Record<string, unknown> | undefined): LockDisplay {
  const reason = details?.['lockReason'] as string | undefined;
  const lockedUntil = details?.['lockedUntil'] as string | undefined;

  if (reason === 'failed_logins') {
    const when = formatLockTime(lockedUntil);
    return {
      message: when
        ? `Your account is temporarily locked due to too many failed sign-in attempts. Try again at ${when}. If you need access sooner, reset your password or contact your administrator.`
        : 'Your account is temporarily locked due to too many failed sign-in attempts. Reset your password or contact your administrator.',
      showResetCta: true,
    };
  }

  if (reason === 'admin_action' || reason === 'admin_locked') {
    return {
      message: 'Your account has been locked. Please contact your administrator.',
      showResetCta: false,
    };
  }

  return {
    message: 'Your account is locked. Please contact your administrator.',
    showResetCta: false,
  };
}

/** Format an ISO `lockedUntil` to a friendly local time, or null if absent/invalid. */
function formatLockTime(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Generic message for a password-login / central-login failure (api-spec.md §3).
 * Deliberately generic for bad credentials — never reveal which field or whether
 * the email exists.
 */
export function loginErrorMessage(err: ApiErrorBody): string {
  switch (err.code) {
    case 'AUTH_INVALID_CREDENTIALS':
      // SEC60 (DEC-73): the same for an unknown email, a wrong password and a Google-only account.
      return 'Invalid email or password. If you usually sign in with Google, use Continue with Google.';
    case 'AUTH_INVITE_PENDING':
      return 'Please accept your invite first, using the link in your invite email.';
    case 'AUTH_ACCOUNT_DEACTIVATED':
      return 'Your account has been deactivated. Contact your administrator.';
    case 'AUTH_GOOGLE_REQUIRED':
      return 'Your company uses Google sign-in. Use "Continue with Google".';
    case 'AUTH_PASSWORD_REQUIRED':
      return "This workspace doesn't allow Google Sign-In. Use your password.";
    // Workspace status (BP-1.7)
    case 'TENANT_SUSPENDED':
      return 'This workspace is suspended. Contact ElevityHub support.';
    case 'TENANT_PAUSED':
      return 'This workspace is paused. Please contact your company admin.';
    case 'RATE_LIMITED':
      return 'Too many attempts. Please try again in a few minutes.';
    case 'AUTH_ACCOUNT_DISABLED':
      return 'This account has been disabled. Contact support.';
    case 'VALIDATION_FAILED':
      return 'Please check your email and password and try again.';
    default:
      return err.message || 'Something went wrong. Please try again.';
  }
}

/** Messages for the 2FA code step and the self-serve 2FA reset (DEC-24). */
export function twoFactorErrorMessage(err: ApiErrorBody): string {
  switch (err.code) {
    case 'AUTH_2FA_CODE_INVALID':
      return 'That code is not valid. Check your authenticator app and try again.';
    case 'AUTH_2FA_CHALLENGE_INVALID':
      return 'This sign-in attempt expired. Please enter your password again.';
    case 'AUTH_OTP_INVALID':
      return 'That code is not valid or has expired. Request a new one.';
    case 'AUTH_2FA_RESET_TOKEN_INVALID':
      return 'This link is invalid, already used, or the reset has already completed.';
    case 'AUTH_ACCOUNT_LOCKED':
      return 'Your account is locked. Contact your administrator.';
    default:
      return err.message || 'Something went wrong. Please try again.';
  }
}

/** Friendly labels for the AUTH_PASSWORD_TOO_WEAK `details.rules` codes (api-spec.md §13). */
export const RESET_RULE_LABELS: Record<string, string> = {
  needs_length: 'Use at least 8 characters',
  too_short: 'Use at least 8 characters',
  needs_letter: 'Add at least 1 letter',
  needs_number: 'Add at least 1 number',
};
