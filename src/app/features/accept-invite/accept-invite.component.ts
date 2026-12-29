// src/app/features/accept-invite/accept-invite.component.ts
import { navigateAfterLogin } from '../../core/auth/post-login';
import { SIGNED_OUT_PATH } from '../../core/auth/sso';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { apiError } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { InvitesService } from '../../core/invites/invites.service';
import type { InvitePreview, InviteTenantPreview } from '../../core/invites/invites.models';
import { ThemeService } from '../../core/tenant/theme.service';
import { roleLabel, rolePillModifier, sortRoles } from '../../core/profile/profile.models';
import { passwordValid } from '../../shared/password/password-policy';
import { PasswordRequirementsComponent } from '../../shared/password/password-requirements.component';
import { AcceptInviteErrorComponent } from './accept-invite-error.component';
import { brandText } from '../../core/brand/brand';

type AcceptInviteState = 'loading' | 'preview' | 'submitting' | 'error' | 'signedIn';

/** Token error codes that flip the whole screen to the error component. */
const TOKEN_ERROR_CODES = [
  'INVITE_TOKEN_INVALID',
  'INVITE_TOKEN_EXPIRED',
  'INVITE_TOKEN_USED',
  'INVITE_TOKEN_INVALIDATED',
  'INVITE_EMAIL_TAKEN',
];

/**
 * Accept Invite — `/accept-invite?token=…` (unauthenticated; flows.md Flow 4-5,
 * api-spec.md §4-5, implementation-notes §6-8). State-machine container that
 * previews the invite (GET), sets the password and activates the account (POST
 * → auto-login), and branches to the error component on any token failure.
 *
 * Renders inside AuthLayout, so this is just the `.auth-card`. On a valid
 * preview we apply the tenant brand pre-auth (implementation-notes §12). If the
 * visitor already has a session, we block the form and offer a sign-out
 * (pitfall §13.9 — a forwarded link must not let one user activate another's
 * account).
 */
@Component({
  selector: 'app-accept-invite',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    PasswordRequirementsComponent,
    AcceptInviteErrorComponent,
  ],
  template: `
    <div class="auth-card">
      @if (state() === 'loading') {
        <div class="invite-loading">
          <div class="spinner"></div>
          <p class="status-body">Loading your invite...</p>
        </div>
      } @else if (state() === 'error') {
        <app-accept-invite-error [errorCode]="errorCode()" [tenant]="tenant()" />
      } @else {
        <!-- preview / submitting / signed-in: same form. A signed-in visitor sees
             the preview with a warning banner + disabled form + a sign-out CTA. -->
        @if (invite(); as inv) {
          @if (tenant(); as tn) {
            @if (signedIn()) {
              <div class="invite-warn" role="alert">
                You're signed in as <strong>{{ currentUser()?.email }}</strong> — sign out to
                accept this invite as <strong>{{ inv.email }}</strong>.
              </div>
            }
            <div class="invite-head">
              <div class="invite-tenant-tile">{{ tenantInitial() }}</div>
              <div class="invite-tenant-name">{{ tn.name }}</div>

              <h1 class="page-title">You've been invited</h1>
              <p class="page-subtitle invite-subtitle">
                Hi <strong>{{ inv.userName }}</strong>, you're being added to
                <strong>{{ tn.name }}</strong> as:
              </p>

              <div class="role-pills invite-roles">
                @for (role of sortRoles(inv.rolesToAssign); track role) {
                  <span
                    class="role-pill"
                    [class.role-pill--admin]="rolePillModifier(role) === 'admin'"
                    [class.role-pill--instructor]="rolePillModifier(role) === 'instructor'"
                    >{{ roleLabel(role) }}</span
                  >
                }
              </div>

              <p class="invite-email">Invitation for <strong>{{ inv.email }}</strong></p>
              <p class="invite-by">Invited by <strong>{{ inv.invitedBy.name }}</strong></p>
            </div>

            <div class="divider"></div>

            <div class="invite-pw">
              @if (existing()) {
                <h2 class="invite-pw-title">Sign in to accept</h2>
                <p class="invite-pw-hint">
                  {{ haveLogin }} Enter that password to join
                  <strong>{{ tn.name }}</strong>. Your password stays the same everywhere.
                </p>
              } @else {
                <h2 class="invite-pw-title">Set your password</h2>
                <p class="invite-pw-hint">Create a password to activate your account and sign in.</p>
              }

              <form [formGroup]="form" (ngSubmit)="onSubmit()">
                <!-- New password (or the existing one, for people who already have a login) -->
                <div class="form-group">
                  <label class="form-label" for="invite-password">{{ existing() ? 'Your password' : 'New password' }}</label>
                  <div class="form-input-wrapper">
                    <input
                      class="form-input has-icon"
                      [type]="showPassword() ? 'text' : 'password'"
                      id="invite-password"
                      formControlName="password"
                      [attr.autocomplete]="existing() ? 'current-password' : 'new-password'"
                      [placeholder]="existing() ? 'Enter your password' : 'Enter a new password'"
                    />
                    <button
                      type="button"
                      class="password-toggle"
                      [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                      (click)="showPassword.set(!showPassword())"
                    >
                      @if (showPassword()) {
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                      } @else {
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                      }
                    </button>
                  </div>
                  @if (existing()) {
                    @if (wrongPassword()) {
                      <p class="field-error">That password is not correct.</p>
                    }
                    <div class="form-meta">
                      <a class="auth-link" routerLink="/forgot-password">Forgot password?</a>
                    </div>
                  } @else {
                    <app-password-requirements [value]="passwordValue()" />
                  }
                </div>

                <!-- Confirm password (new logins only) -->
                @if (!existing()) {
                <div class="form-group">
                  <label class="form-label" for="invite-confirm">Confirm password</label>
                  <div class="form-input-wrapper">
                    <input
                      class="form-input has-icon"
                      [class.is-invalid]="passwordMismatch()"
                      [type]="showConfirm() ? 'text' : 'password'"
                      id="invite-confirm"
                      formControlName="confirm"
                      autocomplete="new-password"
                      placeholder="Type the password again"
                    />
                    <button
                      type="button"
                      class="password-toggle"
                      [attr.aria-label]="showConfirm() ? 'Hide password' : 'Show password'"
                      (click)="showConfirm.set(!showConfirm())"
                    >
                      @if (showConfirm()) {
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                      } @else {
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                      }
                    </button>
                  </div>
                  @if (passwordMismatch()) {
                    <p class="field-error">Passwords do not match</p>
                  }
                </div>
                }

                <button
                  type="submit"
                  class="btn-primary"
                  [disabled]="!canSubmit() || state() === 'submitting' || signedIn()"
                >
                  @if (state() === 'submitting') {
                    <span class="btn-spinner"></span>
                    {{ existing() ? 'Joining...' : 'Activating...' }}
                  } @else {
                    {{ existing() ? 'Accept invite' : 'Activate account' }}
                  }
                </button>
              </form>

              @if (signedIn()) {
                <button type="button" class="btn-secondary invite-signout" (click)="onSignOut()">
                  Sign out
                </button>
              }

              <p class="invite-footnote">
                Already have an account? <a class="auth-link" routerLink="/login">Sign in</a>
              </p>
            </div>
          }
        }
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      /* Loading */
      .invite-loading {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-4);
        padding: var(--space-8) 0;
        text-align: center;
      }

      /* Centered invite header */
      .invite-head {
        text-align: center;
      }
      .invite-tenant-tile {
        width: 64px;
        height: 64px;
        border-radius: 14px;
        background: var(--color-workspace);
        color: #fff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 1.625rem;
        font-weight: var(--weight-extrabold);
        letter-spacing: -0.02em;
        margin-bottom: var(--space-4);
        box-shadow: 0 8px 20px rgba(79, 70, 229, 0.2);
      }
      .invite-tenant-name {
        font-size: var(--text-base);
        font-weight: var(--weight-semibold);
        color: var(--color-text-muted);
        margin-bottom: var(--space-6);
      }
      .invite-head .page-title {
        text-align: center;
      }
      .invite-subtitle {
        margin-bottom: var(--space-5);
      }
      .invite-subtitle strong {
        color: var(--color-text);
        font-weight: var(--weight-semibold);
      }
      .invite-roles {
        justify-content: center;
        margin-bottom: var(--space-5);
      }
      .invite-email {
        font-size: var(--text-sm);
        color: var(--color-text-light);
        margin-bottom: var(--space-1);
      }
      .invite-email strong {
        color: var(--color-text-muted);
        font-weight: var(--weight-semibold);
      }
      .invite-by {
        font-size: var(--text-sm);
        color: var(--color-text-light);
        margin-bottom: 0;
      }
      .invite-by strong {
        color: var(--color-text-muted);
        font-weight: var(--weight-semibold);
      }

      /* Password section (left-aligned) */
      .invite-pw {
        text-align: left;
      }
      .invite-pw-title {
        font-size: var(--text-md);
        font-weight: var(--weight-semibold);
        color: var(--color-text);
        margin-bottom: var(--space-1);
        letter-spacing: -0.01em;
      }
      .invite-pw-hint {
        font-size: var(--text-sm);
        color: var(--color-text-light);
        margin-bottom: var(--space-5);
        line-height: 1.5;
      }
      /* The requirements panel sits just under the new-password input. */
      app-password-requirements {
        display: block;
        margin-top: var(--space-2);
      }
      .invite-footnote {
        text-align: center;
        font-size: var(--text-sm);
        color: var(--color-text-muted);
        margin-top: var(--space-5);
      }

      /* Signed-in warning banner (M2-LU-110): shown above the invite preview when
         an already-authenticated visitor opens the invite. */
      .invite-warn {
        text-align: left;
        background: #fffbeb;
        border: 1px solid #fde68a;
        border-radius: var(--radius-md, 10px);
        color: #92400e;
        font-size: var(--text-sm);
        line-height: 1.5;
        padding: var(--space-3) var(--space-4);
        margin-bottom: var(--space-5);
      }
      .invite-warn strong {
        color: #78350f;
        font-weight: var(--weight-semibold);
      }
      .invite-signout {
        width: 100%;
        margin-top: var(--space-3);
      }
    `,
  ],
})
export class AcceptInviteComponent implements OnInit {
  protected readonly haveLogin = brandText('You already have an ElevityHub login.');
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private invites = inject(InvitesService);
  private auth = inject(AuthService);
  private theme = inject(ThemeService);
  private toast = inject(MessageService);
  private destroyRef = inject(DestroyRef);

  // Template helpers (role display).
  protected readonly sortRoles = sortRoles;
  protected readonly roleLabel = roleLabel;
  protected readonly rolePillModifier = rolePillModifier;

  protected readonly state = signal<AcceptInviteState>('loading');
  protected readonly invite = signal<InvitePreview | null>(null);
  protected readonly tenant = signal<InviteTenantPreview | null>(null);
  protected readonly errorCode = signal<string>('INVITE_TOKEN_INVALID');
  protected readonly currentUser = this.auth.currentUser;
  /** True while an already-signed-in visitor is viewing the invite (M2-LU-110):
   *  the preview still renders, but behind a warning banner + disabled form. */
  protected readonly signedIn = computed(() => this.state() === 'signedIn');

  protected readonly showPassword = signal(false);
  protected readonly showConfirm = signal(false);
  /** Person already has an ElevityHub login: one password field, checked not set (DEC-23). */
  protected readonly existing = computed(() => this.invite()?.existingAccount === true);
  protected readonly wrongPassword = signal(false);

  /** Single-use invite token from `?token=…`; kept in component state only. */
  private token: string | null = null;

  protected readonly form = this.fb.nonNullable.group({
    password: '',
    confirm: '',
  });

  // Signals mirrored off the form so the requirements checklist + gating react live.
  protected readonly passwordValue = toSignal(this.form.controls.password.valueChanges, {
    initialValue: '',
  });
  private readonly confirmValue = toSignal(this.form.controls.confirm.valueChanges, {
    initialValue: '',
  });

  /** First letter of the tenant name for the workspace tile. */
  protected readonly tenantInitial = computed(() =>
    (this.tenant()?.name?.[0] ?? '').toUpperCase(),
  );

  /** Non-empty confirm that doesn't match the password. */
  protected readonly passwordMismatch = computed(
    () => this.confirmValue().length > 0 && this.confirmValue() !== this.passwordValue(),
  );

  /** Existing login: any password typed. New login: all 3 rules pass AND confirm matches. */
  protected readonly canSubmit = computed(() =>
    this.existing()
      ? this.passwordValue().length > 0
      : passwordValid(this.passwordValue()) &&
        this.confirmValue().length > 0 &&
        this.confirmValue() === this.passwordValue(),
  );

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.errorCode.set('INVITE_TOKEN_INVALID');
      this.state.set('error');
      return;
    }
    this.token = token;
    this.loadPreview();
  }

  /** GET the invite preview, apply the tenant brand, and route to the right state. */
  private loadPreview(): void {
    if (!this.token) return;
    this.state.set('loading');
    this.invites
      .preview(this.token)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.invite.set(r.invite);
          this.tenant.set(r.tenant);
          this.theme.applyTenantBrand(r.tenant.primaryColor);
          const authed = !!this.auth.currentUser();
          this.state.set(authed ? 'signedIn' : 'preview');
          // Signed-in visitors see the preview with the activation form disabled;
          // sign-out re-runs this with no session and re-enables it (M2-LU-112).
          if (authed) this.form.disable({ emitEvent: false });
          else this.form.enable({ emitEvent: false });
        },
        error: (err) => {
          this.errorCode.set(apiError(err).code || 'INVITE_TOKEN_INVALID');
          this.state.set('error');
        },
      });
  }

  /**
   * Sign the current user out, then reload the preview. logout() clears the
   * applied tenant brand, so re-running loadPreview re-applies it and drops the
   * visitor into the password form (currentUser is now null).
   */
  async onSignOut(): Promise<void> {
    await this.auth.logout();
    this.loadPreview();
  }

  onSubmit(): void {
    if (!this.canSubmit() || this.state() === 'submitting' || !this.token) return;

    this.state.set('submitting');
    this.wrongPassword.set(false);
    this.form.disable({ emitEvent: false });

    this.invites
      .accept(this.token, this.passwordValue())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if ('twoFactorRequired' in res) {
            // SEC56: 2FA already on for this login: finish on the sign-in code step, as after Google.
            this.router.navigate(['/login'], { queryParams: { twofa: res.challengeToken }, replaceUrl: true });
            return;
          }
          // Cookies are already set by the backend Set-Cookie; prime the session
          // cache so the shell paints authenticated before the home GET /me.
          this.auth.setSessionFromAcceptInvite(res.user, res.tenant);
          sessionStorage.setItem('welcomeToast', res.tenant.name ? `Welcome to ${res.tenant.name}!` : 'Welcome!');
          // Continue as after a sign-in: admins to the admin app (GL-19), 2FA setup if required.
          navigateAfterLogin(
            {
              user: this.auth.currentUser()!,
              redirectTo: res.redirectTo,
              twoFactorSetupRequired: res.twoFactorSetupRequired,
              passwordChangeRequired: res.passwordChangeRequired,
            },
            this.router,
            true,
          );
        },
        error: (err) => {
          const code = apiError(err).code ?? '';
          if (TOKEN_ERROR_CODES.includes(code)) {
            this.errorCode.set(code);
            this.state.set('error');
            return;
          }
          if (code === 'AUTH_SSO_REQUIRED') {
            // SW17: the invite is accepted, but with SSO on a learner gets no session here:
            // they come in through the client's app, and the signed-out page says so.
            void this.router.navigate([SIGNED_OUT_PATH], { replaceUrl: true });
            return;
          }
          if (code === 'INVITE_PASSWORD_WRONG') {
            this.wrongPassword.set(true);
            this.form.enable({ emitEvent: false });
            this.state.set('preview');
            return;
          }
          this.toast.add({
            severity: 'error',
            summary:
              code === 'VALIDATION_ERROR'
                ? 'Password does not meet requirements.'
                : code === 'AUTH_RATE_LIMITED'
                  ? (apiError(err).message ?? 'Too many attempts. Please try again in a few minutes.')
                  : 'Unable to accept invite. Please try again.',
            life: 5000,
          });
          this.form.enable({ emitEvent: false });
          this.state.set('preview');
        },
      });
  }
}
