// Unit tests for the auth message maps (pure functions).
import { describeLock, googleErrorMessage, loginErrorMessage, twoFactorErrorMessage } from './auth-errors';

describe('auth-errors', () => {
  it('maps the 2FA code step and reset codes to friendly messages', () => {
    expect(twoFactorErrorMessage({ code: 'AUTH_2FA_CODE_INVALID', message: '' })).toContain('not valid');
    expect(twoFactorErrorMessage({ code: 'AUTH_2FA_CHALLENGE_INVALID', message: '' })).toContain('expired');
    expect(twoFactorErrorMessage({ code: 'AUTH_OTP_INVALID', message: '' })).toContain('Request a new one');
    expect(twoFactorErrorMessage({ code: 'AUTH_2FA_RESET_TOKEN_INVALID', message: '' })).toContain('invalid');
  });

  it('treats an admin lock (admin_locked) as "contact your administrator", without a reset link', () => {
    const lock = describeLock({ lockReason: 'admin_locked' });
    expect(lock.showResetCta).toBe(false);
    expect(lock.message).toContain('administrator');
  });

  it('shows the unlock time and a reset link for failed-login locks', () => {
    const lock = describeLock({ lockReason: 'failed_logins', lockedUntil: new Date(Date.now() + 60_000).toISOString() });
    expect(lock.showResetCta).toBe(true);
  });

  it('has messages for the new login codes', () => {
    expect(loginErrorMessage({ code: 'AUTH_ACCOUNT_DISABLED', message: '' })).toContain('disabled');
    expect(googleErrorMessage('AUTH_GOOGLE_EMAIL_UNVERIFIED')).toContain('verified');
  });
});
