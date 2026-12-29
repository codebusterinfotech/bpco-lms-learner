// src/app/features/auth/reset-password/reset-password.component.ts
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { apiError } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { RESET_RULE_LABELS } from '../../../core/auth/auth-errors';
import { TenantContextService } from '../../../core/tenant/tenant-context.service';
import { brandIcon, brandName } from '../../../core/brand/brand';

type ResetState = 'form' | 'invalid' | 'success';

/**
 * Reset password — `/reset-password?token=…` (flows.md Flow 7, api-spec.md §13).
 *
 * Reads the reset token from the URL on init (missing → 'invalid'). The form
 * surfaces a live requirements checklist (≥8 chars / ≥1 letter / ≥1 number) and
 * a confirm-match check, both driven by signals mirrored off the reactive form.
 * On success we show the confirmation and bounce to /login after 2s — we never
 * auto-login (all sessions were revoked server-side).
 *
 * Renders inside AuthLayout, so this is just the card. Header branches on the
 * origin: tenant subdomain → a tenant pill (name derived from the subdomain,
 * since the real brand only loads post-auth via /me); central → the Elevity
 * brand mark.
 */
@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="auth-card">
      <!-- Origin-aware header (shown in every state for brand context) -->
      @if (tenant.isCentral) {
        <div class="brand-pill"><img class="brand-pill-mark" [src]="icon" alt="" width="24" height="24"><div class="brand-name">@if (clientName) { {{ clientName }} } @else {Elevity<span class="brand-hub">Hub</span>}</div></div>
      } @else {
        <div class="tenant-pill">
          <div class="tenant-logo-sm">{{ logoLetter }}</div>
          <div class="tenant-name-sm">{{ displayName }}</div>
        </div>
      }

      @switch (state()) {
        @case ('form') {
          <h1 class="page-title">Reset your password</h1>
          <p class="page-subtitle">
            Choose a new password to complete the reset. You'll be signed out
            from all devices.
          </p>

          <form [formGroup]="form" (ngSubmit)="onSubmit()">
            <!-- New password -->
            <div class="form-group">
              <label class="form-label" for="new-password">New password</label>
              <div class="form-input-wrapper">
                <input
                  class="form-input has-icon"
                  [class.is-invalid]="weakRules().length > 0"
                  [type]="showNew() ? 'text' : 'password'"
                  id="new-password"
                  formControlName="newPassword"
                  autocomplete="new-password"
                />
                <button
                  type="button"
                  class="password-toggle"
                  [attr.aria-label]="showNew() ? 'Hide password' : 'Show password'"
                  (click)="showNew.set(!showNew())"
                >
                  @if (showNew()) {
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                  } @else {
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                  }
                </button>
              </div>

              <!-- Live requirements checklist -->
              <div class="requirements">
                <div class="requirements-title">Password requirements</div>
                <ul class="requirements-list">
                  <li class="requirement" [class.satisfied]="ruleLength()">
                    <span class="requirement-icon">
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    </span>
                    At least 8 characters
                  </li>
                  <li class="requirement" [class.satisfied]="ruleLetter()">
                    <span class="requirement-icon">
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    </span>
                    At least 1 letter
                  </li>
                  <li class="requirement" [class.satisfied]="ruleNumber()">
                    <span class="requirement-icon">
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    </span>
                    At least 1 number
                  </li>
                </ul>
              </div>

              <!-- Server-reported weak-password rules (AUTH_PASSWORD_TOO_WEAK) -->
              @for (msg of weakRules(); track $index) {
                <p class="field-error">{{ msg }}</p>
              }
            </div>

            <!-- Confirm password -->
            <div class="form-group">
              <label class="form-label" for="confirm-password">Confirm new password</label>
              <div class="form-input-wrapper">
                <input
                  class="form-input has-icon"
                  [class.is-invalid]="passwordMismatch()"
                  [type]="showConfirm() ? 'text' : 'password'"
                  id="confirm-password"
                  formControlName="confirmPassword"
                  placeholder="Re-enter password"
                  autocomplete="new-password"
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
                <p class="field-error">Passwords don't match</p>
              }
            </div>

            <!-- Generic submit error (VALIDATION_FAILED / unexpected) -->
            @if (formError()) {
              <p class="field-error">{{ formError() }}</p>
            }

            <button
              type="submit"
              class="btn-primary"
              [disabled]="!canSubmit() || submitting()"
            >
              @if (submitting()) {
                <span class="btn-spinner"></span>
                Resetting...
              } @else {
                Reset password
              }
            </button>
          </form>

          <div class="back-link-wrapper">
            <a class="back-link" routerLink="/login">Back to sign in</a>
          </div>
        }

        @case ('invalid') {
          <div class="status-icon status-icon--danger">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          </div>
          <h1 class="page-title">This link is invalid or expired</h1>
          <p class="page-body">
            This password reset link is invalid or has expired. Request a new one.
          </p>
          <a class="btn-primary btn-primary--link" routerLink="/forgot-password">
            Request a new link
          </a>
          <div class="back-link-wrapper">
            <a class="back-link" routerLink="/login">Back to sign in</a>
          </div>
        }

        @case ('success') {
          <div class="status-icon status-icon--success">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h1 class="page-title">Password updated</h1>
          <p class="page-body">
            Your password has been changed successfully. Please sign in with your
            new password.
          </p>
          <div class="security-note">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <span>For your security, you've been signed out of all other devices.</span>
          </div>
          <a class="btn-primary btn-primary--link" routerLink="/login">Sign in</a>
        }
      }
    </div>
  `,
  styles: [
    `
      /* Danger variant of the shared status-icon block (invalid/expired link). */
      .status-icon--danger {
        background: var(--color-danger-soft);
        color: var(--color-danger);
      }
    `,
  ],
})
export class ResetPasswordComponent {
  /** SW60: the client's name, when one is set. */
  protected readonly clientName = brandName();
  protected readonly icon = brandIcon();
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  protected tenant = inject(TenantContextService);

  /** Reset token from `?token=…`; null → nothing to submit against. */
  private readonly token = this.route.snapshot.queryParamMap.get('token');

  protected readonly state = signal<ResetState>(this.token ? 'form' : 'invalid');
  protected readonly submitting = signal(false);
  protected readonly showNew = signal(false);
  protected readonly showConfirm = signal(false);

  /**
   * Server-reported field errors. Cleared on each submit attempt and also as
   * soon as the user edits the new-password field, so a corrected password
   * drops the stale AUTH_PASSWORD_TOO_WEAK messages instead of keeping them
   * red under the live checklist.
   */
  protected readonly weakRules = signal<string[]>([]);
  protected readonly formError = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    newPassword: '',
    confirmPassword: '',
  });

  // Signals mirrored off the reactive form so the checklist reacts as the user types.
  private readonly newPassword = toSignal(
    this.form.controls.newPassword.valueChanges,
    { initialValue: '' },
  );
  private readonly confirmPassword = toSignal(
    this.form.controls.confirmPassword.valueChanges,
    { initialValue: '' },
  );

  // Editing the new password invalidates any stale server weak-rules verdict,
  // so drop those messages (and the is-invalid state they drive) immediately.
  private readonly clearStaleWeakRules = this.form.controls.newPassword.valueChanges
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe(() => this.weakRules.set([]));

  protected readonly ruleLength = computed(() => this.newPassword().length >= 8);
  protected readonly ruleLetter = computed(() => /[A-Za-z]/.test(this.newPassword()));
  protected readonly ruleNumber = computed(() => /[0-9]/.test(this.newPassword()));

  /** Non-empty confirm that doesn't equal the new password. */
  protected readonly passwordMismatch = computed(
    () => this.confirmPassword().length > 0 && this.confirmPassword() !== this.newPassword(),
  );

  /** All three rules pass AND confirm matches (non-empty). */
  protected readonly canSubmit = computed(
    () =>
      this.ruleLength() &&
      this.ruleLetter() &&
      this.ruleNumber() &&
      this.confirmPassword().length > 0 &&
      this.confirmPassword() === this.newPassword(),
  );

  // Derived tenant-header display (pre-auth: only the subdomain is known).
  protected readonly displayName = this.deriveName(this.tenant.subdomain);
  protected readonly logoLetter = (this.tenant.subdomain?.[0] ?? 'W').toUpperCase();

  async onSubmit(): Promise<void> {
    if (!this.canSubmit() || this.submitting()) return;
    if (!this.token) {
      this.state.set('invalid');
      return;
    }

    this.submitting.set(true);
    this.weakRules.set([]);
    this.formError.set(null);

    try {
      await this.auth.resetPassword(this.token, this.form.controls.newPassword.value);
      this.state.set('success');
      // Do NOT auto-login — send the user to a fresh sign-in after a beat.
      setTimeout(() => this.router.navigate(['/login']), 2000);
    } catch (err) {
      const e = apiError(err);
      switch (e.code) {
        case 'AUTH_RESET_TOKEN_INVALID':
          this.state.set('invalid');
          break;
        case 'AUTH_PASSWORD_TOO_WEAK': {
          const rules = (e.details?.['rules'] as string[] | undefined) ?? [];
          const msgs = rules.map((r) => RESET_RULE_LABELS[r] ?? r);
          this.weakRules.set(
            msgs.length ? msgs : ['Please choose a stronger password.'],
          );
          break;
        }
        case 'VALIDATION_FAILED':
          this.formError.set('Please check your password and try again.');
          break;
        default:
          this.formError.set(e.message || 'Something went wrong. Please try again.');
      }
      this.submitting.set(false);
    }
  }

  /** 'acme' → 'Acme'; null/empty → 'Your workspace'. */
  private deriveName(subdomain: string | null): string {
    if (!subdomain) return 'Your workspace';
    return subdomain.charAt(0).toUpperCase() + subdomain.slice(1);
  }
}
