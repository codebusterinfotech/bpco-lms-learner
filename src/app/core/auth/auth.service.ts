// src/app/core/auth/auth.service.ts
import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { apiError } from '../api/api-error';
import { RecaptchaService } from './recaptcha.service';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ThemeService } from '../tenant/theme.service';
import { TenantContextService } from '../tenant/tenant-context.service';
import { isTwoFactorChallenge } from './auth.models';
import type {
  CentralLoginResponse,
  CurrentUser,
  LoginResponse,
  LoginResult,
  MeResponse,
  MeTenant,
  MeUser,
  MyWorkspace,
  RefreshResponse,
  SwitchWorkspaceResponse,
  TenantOption,
  WorkspacePickerResponse,
} from './auth.models';
import { normalizeMe } from './me-normalize';

/** auth endpoints require X-Client-Platform (api-spec.md §2.4). */
const WEB_PLATFORM = new HttpHeaders({ 'X-Client-Platform': 'web' });

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private recaptcha = inject(RecaptchaService);
  private theme = inject(ThemeService);
  private tenantContext = inject(TenantContextService);
  private readonly base = environment.apiBaseUrl; // '/api/v1' (same-origin)

  private _currentUser = signal<CurrentUser | null>(null);
  private _me = signal<MeResponse | null>(null);

  readonly currentUser = this._currentUser.asReadonly();
  /** Full /me profile (permissions, tenant brand, etc.) once loaded. */
  readonly me = this._me.asReadonly();
  readonly unreadNotificationCount = computed(
    () => this._me()?.unreadNotificationCount ?? 0,
  );

  // ---- Tenant login (on a subdomain) --------------------------------------
  /**
   * POST /auth/login — email + password. Returns the redirect target, or a 2FA
   * challenge to finish with verifyTwoFactor() (no session exists until then).
   */
  async login(email: string, password: string, keepSignedIn = true): Promise<LoginResult> {
    const res = await this.withCaptcha((captchaToken) =>
      firstValueFrom(
        this.http.post<LoginResult>(
          `${this.base}/auth/login`,
          // keepSignedIn: "Keep me signed in" (BP-1.4); false = ends when the browser closes.
          captchaToken ? { email, password, keepSignedIn, captchaToken } : { email, password, keepSignedIn },
          { headers: WEB_PLATFORM },
        ),
      ),
    );
    if (isTwoFactorChallenge(res)) return res;
    this._currentUser.set(res.user);
    // Load the fuller /me profile + apply the tenant brand BEFORE the caller
    // navigates to the shell, so the first authenticated paint already carries
    // the tenant's brand color (no baseline-orange → tenant-brand flash on the
    // login first impression). Best-effort: if /me fails we still hold the
    // compact user from the login response and fall back to the baseline brand.
    await this.refreshUser();
    return res;
  }

  // ---- Central login (on elevityhub.com) ----------------------------------
  /**
   * POST /auth/central-login — resolves the user's workspace(s) without a
   * subdomain. Branch on `multiTenant` (api-spec.md §6 / §14): single match →
   * redirect to the tenant callback; multiple → drive the workspace picker.
   * Does NOT set local session state — the session is established later by the
   * exchange flow on the tenant subdomain.
   */
  async centralLogin(
    email: string,
    password: string,
    keepSignedIn = true,
  ): Promise<CentralLoginResponse> {
    return this.withCaptcha((captchaToken) =>
      firstValueFrom(
        this.http.post<CentralLoginResponse>(
          `${this.base}/auth/central-login`,
          captchaToken ? { email, password, keepSignedIn, captchaToken } : { email, password, keepSignedIn },
          { headers: WEB_PLATFORM },
        ),
      ),
    );
  }

  /**
   * Run a login request, and if the API answers AUTH_CAPTCHA_REQUIRED, solve
   * the reCAPTCHA it names and retry once.
   *
   * The challenge only appears after repeated failures from this address or IP,
   * so a normal sign-in makes one request and never loads the reCAPTCHA script.
   * Retrying only once matters: a second AUTH_CAPTCHA_REQUIRED means the token
   * itself was rejected, and looping would just burn attempts.
   */
  private async withCaptcha<T>(attempt: (captchaToken?: string) => Promise<T>): Promise<T> {
    try {
      return await attempt();
    } catch (err) {
      const e = apiError(err);
      const siteKey = (e.details as { siteKey?: string } | undefined)?.siteKey;
      if (e.code !== 'AUTH_CAPTCHA_REQUIRED' || !siteKey) throw err;
      return attempt(await this.recaptcha.execute(siteKey, 'login'));
    }
  }

  /** POST /auth/picker-options (BP-2.4): the workspaces behind a picker token from the Google return. */
  async pickerOptions(pickerToken: string): Promise<TenantOption[]> {
    const res = await firstValueFrom(
      this.http.post<{ tenants: TenantOption[] }>(`${this.base}/auth/picker-options`, { pickerToken }, { headers: WEB_PLATFORM }),
    );
    return res.tenants;
  }

  /** POST /auth/workspace-picker — exchange a picker selection for an exchange token (api-spec.md §7). */
  async workspacePicker(
    pickerToken: string,
    tenantId: string,
  ): Promise<WorkspacePickerResponse> {
    return firstValueFrom(
      this.http.post<WorkspacePickerResponse>(
        `${this.base}/auth/workspace-picker`,
        { pickerToken, tenantId },
        { headers: WEB_PLATFORM },
      ),
    );
  }

  /** GET /auth/my-workspaces (BP-2.3): workspaces this person can open, current one marked. */
  async myWorkspaces(): Promise<MyWorkspace[]> {
    // SW1: one workspace, nothing to switch to (and no request).
    if (this.tenantContext.isSingleWorkspace) return [];
    const res = await firstValueFrom(
      this.http.get<{ workspaces: MyWorkspace[] }>(`${this.base}/auth/my-workspaces`),
    );
    return res.workspaces;
  }

  /** POST /auth/switch-workspace (BP-2.3): one-time link into another workspace, no password. */
  async switchWorkspace(tenantId: string): Promise<SwitchWorkspaceResponse> {
    return firstValueFrom(
      this.http.post<SwitchWorkspaceResponse>(`${this.base}/auth/switch-workspace`, { tenantId }),
    );
  }

  /**
   * POST /auth/exchange — convert an exchange token into a real session
   * (cookies set on the current tenant subdomain). Must be called from the
   * tenant origin (api-spec.md §8). Returns the redirect target.
   */
  async exchange(exchangeToken: string): Promise<LoginResult> {
    const res = await firstValueFrom(
      this.http.post<LoginResult>(
        `${this.base}/auth/exchange`,
        { exchangeToken },
        { headers: WEB_PLATFORM },
      ),
    );
    // A 2FA login still has to pass the code on this origin before a session exists.
    if (isTwoFactorChallenge(res)) return res;
    this._currentUser.set(res.user);
    // Await /me so the tenant brand is applied before the callback navigates to
    // the shell — the "Signing you in…" spinner stays up one round-trip longer
    // and the first authenticated paint is already correctly branded (no flash).
    await this.refreshUser();
    return res;
  }

  // ---- Two-factor (DEC-24) --------------------------------------------------
  /**
   * POST /auth/2fa/verify — finish a 2FA login with an authenticator or backup
   * code. `trustDevice` skips the code on this browser for this workspace (30 days).
   */
  async verifyTwoFactor(challengeToken: string, code: string, trustDevice: boolean): Promise<LoginResponse> {
    const res = await firstValueFrom(
      this.http.post<LoginResponse>(
        `${this.base}/auth/2fa/verify`,
        { challengeToken, code: code.trim(), trustDevice },
        { headers: WEB_PLATFORM },
      ),
    );
    this._currentUser.set(res.user);
    await this.refreshUser();
    return res;
  }

  /** Lost phone + backup codes, step 1: password check, code emailed. Always resolves the same way. */
  async requestTwoFactorReset(email: string, password: string): Promise<void> {
    // The same background captcha as sign-in, after repeated wrong passwords (SEC50).
    await this.withCaptcha((captchaToken) =>
      firstValueFrom(
        this.http.post(
          `${this.base}/auth/2fa/reset/request`,
          captchaToken ? { email, password, captchaToken } : { email, password },
          { headers: WEB_PLATFORM },
        ),
      ),
    );
  }

  /** Step 2: the emailed code schedules removal after the waiting period. Returns when. */
  async confirmTwoFactorReset(email: string, code: string): Promise<{ resetAt: string }> {
    return firstValueFrom(
      this.http.post<{ resetAt: string }>(
        `${this.base}/auth/2fa/reset/confirm`,
        { email, code: code.trim() },
        { headers: WEB_PLATFORM },
      ),
    );
  }

  /** Cancel a scheduled reset with the token from the email link. */
  async cancelTwoFactorReset(token: string): Promise<void> {
    await firstValueFrom(
      this.http.post(`${this.base}/auth/2fa/reset/cancel`, { token }, { headers: WEB_PLATFORM }),
    );
  }

  // ---- Logout --------------------------------------------------------------
  /** POST /auth/logout — idempotent (api-spec.md §10). */
  async logout(): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(`${this.base}/auth/logout`, {}, { headers: WEB_PLATFORM }),
      );
    } catch {
      // idempotent — ignore network / already-logged-out errors
    }
    this.clearSession();
  }

  /** Clear local auth state without a network call (used by the 401 interceptor). */
  clearSession(): void {
    this._currentUser.set(null);
    this._me.set(null);
    this.theme.applyTenantBrand(null); // revert to the Elevity orange baseline
  }

  // ---- Session restore -----------------------------------------------------
  /**
   * App-boot session restore (api-spec.md §9, §11). Uses the refresh cookie to
   * mint a fresh session, then loads /me. No valid session → leaves state null;
   * route guards send the user to login. Skipped on the central origin, where
   * there is no tenant session cookie to restore.
   */
  async bootstrapSession(): Promise<void> {
    // Central origin (elevityhub.com) has no tenant session to restore, and
    // /auth/refresh + /me are tenant-subdomain-only (api-spec.md §2 surface
    // table). Skip the guaranteed-to-fail round-trip so first paint isn't
    // blocked on it.
    if (this.tenantContext.isCentral) return;
    const ok = await this.refresh();
    if (ok) await this.refreshUser();
  }

  /** GET /me → populate full profile + compact user. Returns null on 401. */
  async refreshUser(): Promise<CurrentUser | null> {
    try {
      const raw = await firstValueFrom(
        this.http.get<unknown>(`${this.base}/me`, { headers: WEB_PLATFORM }),
      );
      // Reconcile whatever envelope the backend sent (flat vs { user, tenant })
      // into the canonical shape — see me-normalize / deferred-items #5.
      this.applyMe(normalizeMe(raw as never));
      return this._currentUser();
    } catch {
      return null;
    }
  }

  /**
   * Overwrite the cached /me profile and re-derive the compact user + tenant
   * brand from it. Used by refreshUser, the My Profile save (PATCH /me), and
   * the accept-invite auto-login — one place that keeps _me, _currentUser and
   * the applied brand color in sync.
   */
  applyMe(me: MeResponse): void {
    this._me.set(me);
    // Apply the tenant's brand color to the authenticated shell (api-spec.md
    // §11 "tenant block usage"; design-tokens.md two-layer brand system).
    this.theme.applyTenantBrand(me.tenant.primaryColor ?? null);
    this._currentUser.set(this.fromMe(me));
  }

  /**
   * Patch just the user block of the cached profile — used after PATCH /me so
   * the topbar name/avatar update immediately without a second round-trip.
   */
  patchCachedUser(user: MeUser): void {
    const me = this._me();
    if (me) this.applyMe({ ...me, user });
  }

  /**
   * Establish local session state after a successful invite accept. Cookies are
   * already set by the backend's Set-Cookie; we just prime _me/_currentUser +
   * brand so the shell paints correctly before the home GET /me confirms.
   */
  setSessionFromAcceptInvite(user: MeUser, tenant: MeTenant): void {
    this.applyMe({ user, tenant, unreadNotificationCount: 0 });
  }

  private renewal: Promise<boolean> | null = null;

  /**
   * Renew the session once for everyone waiting (BP-1.4): requests that fail
   * together with an expired token share this one POST /auth/refresh.
   */
  renewOnce(): Promise<boolean> {
    this.renewal ??= this.refresh().finally(() => (this.renewal = null));
    return this.renewal;
  }

  /** POST /auth/refresh — rotate tokens. Returns true if a session was restored. */
  async refresh(): Promise<boolean> {
    try {
      const res = await firstValueFrom(
        this.http.post<RefreshResponse>(
          `${this.base}/auth/refresh`,
          {},
          { headers: WEB_PLATFORM },
        ),
      );
      this._currentUser.set(res.user);
      return true;
    } catch {
      return false;
    }
  }

  // ---- Password reset ------------------------------------------------------
  /** POST /auth/forgot-password — always resolves (anti-enumeration, api-spec.md §12). */
  async requestPasswordReset(email: string): Promise<void> {
    await firstValueFrom(
      this.http.post(
        `${this.base}/auth/forgot-password`,
        { email },
        { headers: WEB_PLATFORM },
      ),
    );
  }

  /** POST /auth/reset-password — throws ApiError on weak password / bad token (api-spec.md §13). */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    await firstValueFrom(
      this.http.post(
        `${this.base}/auth/reset-password`,
        { token, newPassword },
        { headers: WEB_PLATFORM },
      ),
    );
  }

  // ---- State helpers -------------------------------------------------------
  get isAuthenticated(): boolean {
    return this._currentUser() !== null;
  }

  private fromMe(me: MeResponse): CurrentUser {
    return {
      id: me.user.id,
      email: me.user.email,
      name: me.user.name,
      avatarUrl: me.user.avatarUrl,
      roles: me.user.roles,
      tenantId: me.tenant.id,
      subdomain: me.tenant.subdomain,
    };
  }
}
