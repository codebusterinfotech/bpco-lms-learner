// src/app/features/auth/login/central-login.component.ts
import { Component, OnInit, inject, signal } from '@angular/core';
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
import { googleErrorMessage, loginErrorMessage } from '../../../core/auth/auth-errors';
import { brandIcon, displayName } from '../../../core/brand/brand';

/**
 * Central login card (central-login mockup). Rendered on the central origin
 * (elevityhub.com), where there is no tenant yet — the user signs in with their
 * work email and we route them to the right workspace (api-spec.md §6, §14).
 * Single-tenant → brief redirecting state then a full-page hop to the tenant's
 * /auth/callback; multi-tenant → the workspace picker (state via Router extras,
 * never localStorage). "Continue with Google" returns here (BP-2.4, DEC-26):
 * the API then jumps into the workspace or sends ?picker= / ?error= back.
 */
@Component({
  selector: 'app-central-login',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-card">
      <div class="auth-hero">
        <img class="brand-mark" [src]="icon" [alt]="product" width="60" height="60">
        <h1 class="hero-title">Sign in to {{ product }}</h1>
        <p class="hero-subtitle">
          Use your work email — we'll route you to the right workspace.
        </p>
      </div>

      @if (redirectingTo(); as name) {
        <div class="spinner-wrapper"><div class="spinner"></div></div>
        <div class="redirect-status">
          <p class="status-title">Taking you to {{ name }}…</p>
        </div>
      } @else {
        <!-- Google sign-in came back with a problem (?error=<code>, BP-2.4) -->
        @if (googleError(); as msg) {
          <div class="auth-alert" role="alert" data-testid="google-error">
            <div class="auth-alert-text">{{ msg }}</div>
          </div>
        }
        @if (formAlert(); as msg) {
          <div class="auth-alert" role="alert">
            <span class="auth-alert-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </span>
            <div class="auth-alert-text">{{ msg }}</div>
          </div>
        }

        <form [formGroup]="form" (ngSubmit)="onSubmit()">
          <div class="form-group">
            <label class="form-label" for="email">Email address</label>
            <div class="form-input-wrapper">
              <input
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
        <!-- MUST be an <a> (full-page navigation) — never a fetch. Google returns to app. (BP-2.4). -->
        <a [href]="googleInitiateUrl" class="btn-google" [class.disabled]="submitting()" [attr.aria-disabled]="submitting()" [attr.tabindex]="submitting() ? -1 : null">
          <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
            <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
            <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
            <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
            <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
          </svg>
          Continue with Google
        </a>

        <div class="info-note" data-testid="no-password-note">No password yet? Use the link in your invite email, or ask your company admin.</div>
      }
    </div>
  `,
  styles: [
    `
      .redirect-status {
        text-align: center;
      }
    `,
  ],
})
export class CentralLoginComponent implements OnInit {
  /** SW60: the name and icon people see, the client's when one is set. */
  protected readonly product = displayName();
  protected readonly icon = brandIcon();
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private tenant = inject(TenantContextService);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
    /** "Keep me signed in" (BP-1.4); unticked = ends when the browser closes. */
    keepSignedIn: [true],
  });

  protected readonly submitting = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly formAlert = signal<string | null>(null);
  protected readonly googleError = signal<string | null>(null);
  private route = inject(ActivatedRoute);

  /** "Continue with Google" on app. (BP-2.4): follows the "Keep me signed in" box. */
  get googleInitiateUrl(): string {
    return `/api/v1/auth/google/initiate${this.form.controls.keepSignedIn.value ? '' : '?keep=0'}`;
  }

  /** Back from Google: ?error=<code> shows why; ?picker=<token> opens the workspace picker. */
  async ngOnInit(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const error = params.get('error');
    const picker = params.get('picker');
    if (error || picker) this.router.navigate([], { queryParams: {}, replaceUrl: true });
    if (error) this.googleError.set(googleErrorMessage(error));
    if (!picker) return;
    try {
      const tenants = await this.auth.pickerOptions(picker);
      this.router.navigate(['/workspace-picker'], { state: { pickerToken: picker, tenants } });
    } catch {
      this.googleError.set('Your workspace selection expired. Please sign in again.');
    }
  }
  /** Server-side field error (400 VALIDATION_FAILED) shown inline on the field. */
  private readonly serverFieldError = signal<{
    field: string;
    message: string;
  } | null>(null);
  /** Tenant name shown during the brief redirect-to-callback state. */
  protected readonly redirectingTo = signal<string | null>(null);

  constructor() {
    // Clear a server-side field error as soon as the user edits the form, so a
    // stale VALIDATION_FAILED message doesn't linger after they fix the input.
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.serverFieldError.set(null));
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
    this.formAlert.set(null);
    this.serverFieldError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.form.disable();

    try {
      const res = await this.auth.centralLogin(email, password, this.form.controls.keepSignedIn.value);

      if (res.multiTenant === false) {
        // Single workspace — show a brief redirecting state, then hop to the
        // tenant subdomain's callback which exchanges the token for cookies.
        this.redirectingTo.set(res.tenantName);
        const url = this.tenant.buildTenantUrl(
          res.subdomain,
          `/auth/callback?exchange=${encodeURIComponent(res.exchangeToken)}`,
        );
        setTimeout(() => {
          window.location.href = url;
        }, 600);
      } else {
        // Multiple workspaces — hand the picker its token + tenants via Router
        // state (NOT localStorage; implementation-notes.md §4).
        this.router.navigate(['/workspace-picker'], {
          state: {
            pickerToken: res.pickerToken,
            tenants: res.tenants,
            email,
          },
        });
      }
    } catch (err) {
      this.form.enable();
      this.submitting.set(false);
      const e = apiError(err);
      const field = e.details?.['field'] as string | undefined;
      if (e.code === 'VALIDATION_FAILED' && field) {
        // 400 VALIDATION_FAILED with a field → inline .field-error on that field
        // (api-spec.md §6), matching tenant-login's pattern.
        this.serverFieldError.set({
          field,
          message: e.message || 'Please check this field.',
        });
      } else {
        this.formAlert.set(loginErrorMessage(e));
      }
    }
  }
}
