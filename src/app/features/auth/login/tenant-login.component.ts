// src/app/features/auth/login/tenant-login.component.ts
import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContextService } from '../../../core/tenant/tenant-context.service';
import { apiError } from '../../../core/api/api-error';
import {
  describeLock,
  googleErrorMessage,
  loginErrorMessage,
  type LockDisplay,
} from '../../../core/auth/auth-errors';
import { isTwoFactorChallenge, type LoginResponse } from '../../../core/auth/auth.models';
import { navigateAfterLogin } from '../../../core/auth/post-login';
import { TwoFactorStepComponent } from '../two-factor/two-factor-step.component';

/**
 * Tenant login card (learner-login + google-signin-error mockups). Rendered on a
 * tenant subdomain, where we know the subdomain but not the tenant's real brand
 * (name/logo/color load post-auth via /me), so the header is derived from the
 * subdomain. Password login + Google Sign-In (an anchor, never a fetch), plus
 * the recoverable-error surfaces: locked account, Google-required, Google OAuth
 * failures (?error=<code>), and generic credential errors.
 */
@Component({
  selector: 'app-tenant-login',
  imports: [ReactiveFormsModule, RouterLink, TwoFactorStepComponent],
  template: `
    <div class="auth-stack">
      @if (twoFactorChallenge(); as challenge) {
        <!-- 2FA on: second step after password, central login or Google (DEC-24) -->
        <div class="auth-card">
          <app-two-factor-step
            [challengeToken]="challenge"
            (verified)="onVerified($event)"
            (cancelled)="onTwoFactorCancelled($event)"
          />
        </div>
      } @else {
      <div class="auth-card">
        <!-- Google OAuth failure (?error=<code>) — dismissible, above header -->
        @if (googleError(); as msg) {
          <div class="auth-alert" role="alert">
            <span class="auth-alert-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </span>
            <div class="auth-alert-text">
              <strong>Google sign-in failed</strong>
              {{ msg }}
            </div>
            <button type="button" class="auth-alert-close" (click)="googleError.set(null)" aria-label="Dismiss">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        }

        <!-- Locked account — prominent, above header -->
        @if (lockAlert(); as lock) {
          <div class="auth-alert" role="alert">
            <span class="auth-alert-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </span>
            <div class="auth-alert-text">
              {{ lock.message }}
              @if (lock.showResetCta) {
                <a class="auth-alert-cta" routerLink="/forgot-password">Reset my password</a>
              }
            </div>
          </div>
        }

        <!-- Generic / Google-required error -->
        @if (formAlert(); as msg) {
          <div class="auth-alert" role="alert">
            <span class="auth-alert-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </span>
            <div class="auth-alert-text">{{ msg }}</div>
          </div>
        }

        <div class="tenant-header">
          <div class="tenant-logo">{{ tenantInitial }}</div>
          <h1 class="tenant-title">{{ tenantName }}</h1>
          <p class="tenant-subtitle">Sign in to continue your learning</p>
        </div>

        @if (!googleRequired()) {
          <form [formGroup]="form" (ngSubmit)="onSubmit()">
            <div class="form-group">
              <label class="form-label" for="email">Email address</label>
              <div class="form-input-wrapper">
                <input
                  #emailInput
                  class="form-input"
                  [class.is-invalid]="!!emailError()"
                  type="email"
                  id="email"
                  formControlName="email"
                  placeholder="you@company.com"
                  autocomplete="email"
                />
              </div>
              @if (emailError(); as msg) {
                <div class="field-error">{{ msg }}</div>
              }
            </div>

            <div class="form-group">
              <label class="form-label" for="password">Password</label>
              <div class="form-input-wrapper">
                <input
                  class="form-input has-icon"
                  [class.is-invalid]="!!passwordError()"
                  [type]="showPassword() ? 'text' : 'password'"
                  id="password"
                  formControlName="password"
                  placeholder="••••••••"
                  autocomplete="current-password"
                />
                <button
                  type="button"
                  class="password-toggle"
                  (click)="showPassword.set(!showPassword())"
                  [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                </button>
              </div>
              @if (passwordError(); as msg) {
                <div class="field-error">{{ msg }}</div>
              }
              <div class="form-meta form-meta--split">
                <label class="keep-signed-in">
                  <input type="checkbox" formControlName="keepSignedIn" />
                  <span>Keep me signed in</span>
                </label>
                <a class="auth-link" routerLink="/forgot-password">Forgot password?</a>
              </div>
            </div>

            <button type="submit" class="btn-primary" [disabled]="submitting()">
              @if (submitting()) {
                <span class="btn-spinner"></span> Signing in…
              } @else {
                Sign in
              }
            </button>
          </form>

          <div class="divider"><span>or</span></div>
        }

        <!-- MUST be an <a> (full-page navigation) — never a fetch. -->
        <a [href]="googleInitiateUrl" class="btn-google" [class.disabled]="submitting()" [attr.aria-disabled]="submitting()" [attr.tabindex]="submitting() ? -1 : null">
          <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
            <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
            <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
            <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
            <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
          </svg>
          Sign in with Google
        </a>

        <div class="info-note" data-testid="no-password-note">No password yet? Use the link in your invite email, or ask your company admin.</div>
      </div>

      @if (!singleWorkspace) {
      <div class="central-link-wrapper">
        Wrong workspace?<a class="auth-link" [href]="centralLoginUrl">Sign in centrally</a>
      </div>
      }
      }
    </div>
  `,
})
export class TenantLoginComponent implements OnInit {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private tenant = inject(TenantContextService);

  private readonly emailInput =
    viewChild<ElementRef<HTMLInputElement>>('emailInput');

  // Derived tenant identity (pre-auth we only know the subdomain).
  private readonly sub = this.tenant.subdomain ?? '';
  protected readonly tenantName = this.sub
    ? this.sub.charAt(0).toUpperCase() + this.sub.slice(1)
    : 'Your workspace';
  protected readonly tenantInitial = this.tenantName.charAt(0).toUpperCase();

  protected readonly centralLoginUrl = this.tenant.buildCentralUrl('/login');
  /** SW1: one workspace, so there is no other sign-in page to offer. */
  protected readonly singleWorkspace = this.tenant.isSingleWorkspace;

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
    /** "Keep me signed in" (BP-1.4); unticked = ends when the browser closes. */
    keepSignedIn: [true],
  });

  protected readonly submitting = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly lockAlert = signal<LockDisplay | null>(null);
  protected readonly formAlert = signal<string | null>(null);
  protected readonly googleRequired = signal(false);
  protected readonly googleError = signal<string | null>(null);
  /** Set while the person must enter their 2FA code. */
  protected readonly twoFactorChallenge = signal<string | null>(null);
  private readonly serverFieldError = signal<{
    field: string;
    message: string;
  } | null>(null);

  constructor() {
    // A server-side field error (400 VALIDATION_FAILED) only reflects the
    // submitted value — clear it the moment the user edits the form so the
    // stale is-invalid border + message don't linger until the next submit.
    this.form.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.serverFieldError.set(null));
  }

  get googleInitiateUrl(): string {
    // Google follows the "Keep me signed in" box (BP-1.4).
    const keep = this.form.controls.keepSignedIn.value;
    // Google always returns to app. (BP-2.4, DEC-26), which sends the person back here.
    const q = `from=${encodeURIComponent(this.tenant.subdomain ?? '')}${keep ? '' : '&keep=0'}`;
    return this.tenant.buildCentralUrl(`/api/v1/auth/google/initiate?${q}`);
  }

  ngOnInit(): void {
    // Google sign-in or central login with 2FA on lands here as ?twofa=<challenge>.
    const twofa = this.route.snapshot.queryParamMap.get('twofa');
    if (twofa) {
      this.twoFactorChallenge.set(twofa);
      // Strip the single-use challenge from the URL / history.
      this.router.navigate(['/login'], { replaceUrl: true });
      return;
    }
    // Google OAuth failures land back here as ?error=<code> (flows.md Flow 3).
    const code = this.route.snapshot.queryParamMap.get('error');
    if (code) {
      this.googleError.set(googleErrorMessage(code));
      // Strip ?error so a reload doesn't re-show the banner.
      this.router.navigate(['/login'], { replaceUrl: true });
    }
  }

  protected emailError(): string | null {
    const server = this.serverFieldError();
    if (server?.field === 'email') return server.message;
    const c = this.form.controls.email;
    if (c.touched && c.invalid) {
      if (c.hasError('required')) return 'Email is required.';
      if (c.hasError('email')) return 'Enter a valid email address.';
    }
    return null;
  }

  protected passwordError(): string | null {
    const server = this.serverFieldError();
    if (server?.field === 'password') return server.message;
    const c = this.form.controls.password;
    if (c.touched && c.hasError('required')) return 'Password is required.';
    return null;
  }

  protected async onSubmit(): Promise<void> {
    this.lockAlert.set(null);
    this.formAlert.set(null);
    this.googleError.set(null);
    this.serverFieldError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.form.disable();

    try {
      const res = await this.auth.login(email, password, this.form.controls.keepSignedIn.value);
      if (isTwoFactorChallenge(res)) {
        // No session yet: show the code step (GL-5 fix, DEC-24).
        this.twoFactorChallenge.set(res.challengeToken);
        this.form.enable();
        this.submitting.set(false);
        return;
      }
      // Navigating away — leave the form disabled/spinning.
      navigateAfterLogin(res, this.router);
    } catch (err) {
      this.form.enable();
      this.submitting.set(false);
      this.handleError(err);
    }
  }

  protected onVerified(res: LoginResponse): void {
    navigateAfterLogin(res, this.router);
  }

  protected onTwoFactorCancelled(message: string | null): void {
    this.twoFactorChallenge.set(null);
    this.formAlert.set(message);
    this.form.controls.password.setValue('');
  }

  private handleError(err: unknown): void {
    const e = apiError(err);
    switch (e.code) {
      case 'AUTH_ACCOUNT_LOCKED':
        this.lockAlert.set(describeLock(e.details));
        break;
      case 'AUTH_GOOGLE_REQUIRED':
        this.googleRequired.set(true);
        this.formAlert.set('This workspace requires Google Sign-In.');
        break;
      case 'VALIDATION_FAILED': {
        const field = e.details?.['field'] as string | undefined;
        if (field) {
          this.serverFieldError.set({
            field,
            message: e.message || 'Please check this field.',
          });
        } else {
          this.formAlert.set(loginErrorMessage(e));
        }
        break;
      }
      default:
        this.formAlert.set(loginErrorMessage(e));
        this.focusEmail();
    }
  }

  private focusEmail(): void {
    // Wait a tick for the form to re-enable before focusing.
    setTimeout(() => this.emailInput()?.nativeElement.focus(), 0);
  }
}
