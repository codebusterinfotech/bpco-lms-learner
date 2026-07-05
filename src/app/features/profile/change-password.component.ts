// src/app/features/profile/change-password.component.ts
import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { apiError } from '../../core/api/api-error';
import { CanComponentDeactivate } from '../../core/guards/can-deactivate.guard';
import { MeService } from '../../core/profile/me.service';
import { ConfirmService } from '../../shared/confirm/confirm.service';
import { PasswordRequirementsComponent } from '../../shared/password/password-requirements.component';
import { passwordValid } from '../../shared/password/password-policy';

/**
 * Change Password — `/profile/change-password` (api-spec §3, flows Flow 3,
 * impl-notes §5). A single-column form (current / new / confirm) rendered inside
 * the app shell. The new-password field carries the live requirements checklist
 * and gates submit via {@link passwordValid}; confirm is client-only (never sent).
 *
 * On success we clear the form, toast the session-revocation notice (impl-notes
 * §5 — the "signed out from other devices" clause matters), and return to
 * /profile. A wrong current password (AUTH_INVALID_CREDENTIALS) surfaces inline
 * and must NOT trigger the global 401 redirect — the session is still valid.
 *
 * Implements CanComponentDeactivate so navigating away with a dirty form pops the
 * shared "Discard changes?" confirm (impl-notes §9).
 */
@Component({
  selector: 'app-change-password',
  imports: [ReactiveFormsModule, RouterLink, PasswordRequirementsComponent],
  template: `
    <div class="lp">
      <div class="lp-breadcrumb">
        <a class="lp-crumb" routerLink="/profile">My Profile</a>
        <span class="lp-crumb-sep">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
        </span>
        <span class="lp-crumb lp-crumb--current">Change password</span>
      </div>

      <h1 class="lp-h1">Change password</h1>

      <div class="card">
        <form [formGroup]="form" (ngSubmit)="onSubmit()">
          <section class="card-section">
            <div class="section-title">Update your password</div>
            <p class="section-hint">
              Choose a strong password you don't use elsewhere. After changing,
              you'll be signed out from your other devices automatically.
            </p>

            <div class="form-narrow">
              <!-- Current password -->
              <div class="form-group">
                <label class="form-label" for="current-password">Current password</label>
                <div class="form-input-wrapper">
                  <input
                    class="form-input has-icon"
                    [class.is-invalid]="wrongCurrent()"
                    [type]="showCurrent() ? 'text' : 'password'"
                    id="current-password"
                    formControlName="currentPassword"
                    autocomplete="current-password"
                  />
                  <button
                    type="button"
                    class="password-toggle"
                    [attr.aria-label]="showCurrent() ? 'Hide password' : 'Show password'"
                    (click)="showCurrent.set(!showCurrent())"
                  >
                    @if (showCurrent()) {
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                    } @else {
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    }
                  </button>
                </div>
                @if (wrongCurrent()) {
                  <p class="field-error">Current password is incorrect.</p>
                }
              </div>

              <!-- New password + live requirements -->
              <div class="form-group">
                <label class="form-label" for="new-password">New password</label>
                <div class="form-input-wrapper">
                  <input
                    class="form-input has-icon"
                    [class.is-invalid]="newPasswordError() !== null"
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
                <app-password-requirements [value]="newPasswordValue()" />
                @if (newPasswordError(); as err) {
                  <p class="field-error">{{ err }}</p>
                }
              </div>

              <!-- Confirm new password -->
              <div class="form-group">
                <label class="form-label" for="confirm-password">Confirm new password</label>
                <div class="form-input-wrapper">
                  <input
                    class="form-input has-icon"
                    [class.is-invalid]="passwordMismatch()"
                    [type]="showConfirm() ? 'text' : 'password'"
                    id="confirm-password"
                    formControlName="confirmPassword"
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
                  <p class="field-error">Passwords do not match</p>
                }
              </div>
            </div>
          </section>

          <div class="card-footer">
            <button type="button" class="btn-secondary" (click)="onCancel()">Cancel</button>
            <button type="submit" class="btn-primary" [disabled]="!canSubmit() || submitting()">
              @if (submitting()) {
                <span class="btn-spinner"></span>
                Updating...
              } @else {
                Update password
              }
            </button>
          </div>
        </form>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      /* The shared .btn-primary is full-width (auth cards); in the card footer it
         should hug its label alongside Cancel, right-aligned. */
      .card-footer .btn-primary {
        width: auto;
        margin-top: 0;
      }
      @media (max-width: 767px) {
        /* Mockup action bar: the two buttons split the row 50/50. */
        .card-footer .btn-primary,
        .card-footer .btn-secondary {
          flex: 1;
        }
      }
    `,
  ],
})
export class ChangePasswordComponent implements CanComponentDeactivate {
  private fb = inject(FormBuilder);
  private meService = inject(MeService);
  private router = inject(Router);
  private confirmService = inject(ConfirmService);
  private toast = inject(MessageService);
  private destroyRef = inject(DestroyRef);

  protected readonly submitting = signal(false);
  protected readonly showCurrent = signal(false);
  protected readonly showNew = signal(false);
  protected readonly showConfirm = signal(false);

  /** Server verdict: current password was wrong (drives the inline field error). */
  protected readonly wrongCurrent = signal(false);
  /** Server-reported new-password error (policy / reuse). Null when clear. */
  protected readonly newPasswordError = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  // Signals mirrored off the reactive form so gating + the checklist react live.
  protected readonly currentValue = toSignal(this.form.controls.currentPassword.valueChanges, {
    initialValue: '',
  });
  protected readonly newPasswordValue = toSignal(this.form.controls.newPassword.valueChanges, {
    initialValue: '',
  });
  protected readonly confirmValue = toSignal(this.form.controls.confirmPassword.valueChanges, {
    initialValue: '',
  });

  // Editing the current password invalidates a stale "wrong password" verdict.
  private readonly clearWrongCurrent = this.form.controls.currentPassword.valueChanges
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe(() => this.wrongCurrent.set(false));

  // Editing the new password drops any stale server policy/reuse error.
  private readonly clearNewPasswordError = this.form.controls.newPassword.valueChanges
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe(() => this.newPasswordError.set(null));

  /** Non-empty confirm that doesn't equal the new password. */
  protected readonly passwordMismatch = computed(
    () => this.confirmValue().length > 0 && this.confirmValue() !== this.newPasswordValue(),
  );

  /** Current filled, new meets policy, and confirm matches (non-empty). */
  protected readonly canSubmit = computed(
    () =>
      this.currentValue().length > 0 &&
      passwordValid(this.newPasswordValue()) &&
      this.confirmValue().length > 0 &&
      this.confirmValue() === this.newPasswordValue(),
  );

  onSubmit(): void {
    if (!this.canSubmit() || this.submitting()) return;

    this.submitting.set(true);
    this.wrongCurrent.set(false);
    this.newPasswordError.set(null);

    this.meService
      .changePassword({
        currentPassword: this.form.controls.currentPassword.value,
        newPassword: this.form.controls.newPassword.value,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.form.reset();
          this.form.markAsPristine();
          const msg =
            res.otherSessionsRevoked === 0
              ? 'Password changed.'
              : 'Password changed. You have been signed out from your other devices.';
          this.toast.add({ severity: 'success', summary: msg, life: 6000 });
          this.router.navigate(['/profile']);
        },
        error: (err) => {
          this.submitting.set(false);
          const e = apiError(err);
          // fieldErrors under `details` (codebase convention), top-level fallback.
          const fieldErrors = (e.details?.['fieldErrors'] ??
            (e as { fieldErrors?: Record<string, string> }).fieldErrors) as
            | Record<string, string>
            | undefined;
          if (e.code === 'AUTH_INVALID_CREDENTIALS' || e.code === 'PASSWORD_CURRENT_WRONG') {
            this.wrongCurrent.set(true);
          } else if (e.code === 'VALIDATION_ERROR' || e.code === 'PASSWORD_POLICY_VIOLATION') {
            this.newPasswordError.set(
              fieldErrors?.['newPassword'] || 'Please choose a stronger password.',
            );
          } else if (e.code === 'PASSWORD_REUSE') {
            this.newPasswordError.set("Please choose a password you haven't used recently.");
          } else {
            this.toast.add({
              severity: 'error',
              summary: 'Unable to change password. Please try again.',
              life: 5000,
            });
          }
        },
      });
  }

  /** Cancel → back to /profile. The CanDeactivate guard handles the dirty prompt. */
  onCancel(): void {
    this.router.navigate(['/profile']);
  }

  /** Native leave prompt on tab close/reload while the form has unsaved edits. */
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.form.dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  /** Dirty-form guard (impl-notes §9): confirm before discarding unsaved edits. */
  canDeactivate(): boolean | Promise<boolean> {
    if (!this.form.dirty) return true;
    return this.confirmService.confirm({
      title: 'Discard changes?',
      message: 'Your unsaved changes will be lost.',
      confirmLabel: 'Discard',
      cancelLabel: 'Stay',
      severity: 'danger',
    });
  }
}
