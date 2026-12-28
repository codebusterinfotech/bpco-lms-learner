// src/app/features/profile/profile.component.ts
import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { apiError, type ApiErrorBody } from '../../core/api/api-error';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { hasOwnPassword } from '../../core/auth/sso';
import type { MeUser } from '../../core/auth/auth.models';
import { MeService } from '../../core/profile/me.service';
import {
  roleLabel,
  rolePillModifier,
  sortRoles,
  type UpdateMeDto,
} from '../../core/profile/profile.models';
import { ConfirmService } from '../../shared/confirm/confirm.service';
import type { CanComponentDeactivate } from '../../core/guards/can-deactivate.guard';

/**
 * VALIDATION_ERROR body carries per-field messages the base ApiErrorBody type
 * doesn't declare — apiError() preserves them at runtime (api-spec §2 envelope).
 */
interface ValidationErrorBody extends ApiErrorBody {
  fieldErrors?: Record<string, string>;
}

/**
 * My Profile — `/profile` (flows.md Flow 1-2, api-spec.md §1-2).
 *
 * Renders inside the app shell (topbar/sidebar/bottom-nav are the shell's). Two
 * sections in one card: an editable "About you" (name + optional mobile) and a
 * read-only "Workspace details" block (email, department, designation, employee
 * id, roles, change-password link) the admin owns. Save PATCHes only the diffed
 * editable fields (impl-notes §4) and syncs the topbar via patchCachedUser. A
 * dirty form guards navigation via the CanDeactivate confirm (impl-notes §9).
 *
 * Read-only fields carry `.readonly-row` so _module2.scss collapses them to
 * label-left / value-right rows under 768px. Password is an inline link-button
 * in the grid on desktop and a full-width tappable row on mobile; a mobile-only
 * "Sign out" sits at the very bottom because the mobile topbar has no user menu.
 *
 * SW32 (client copy): `environment.profileViewOnly` shows name and mobile as text too, with no
 * Save/Cancel; `environment.profileHideCertificates` leaves out the "My content" card.
 * SW38: `environment.profileNumberLabel` shows the person's number in place of Email and Employee ID.
 */
@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="lp">
      <div class="lp-breadcrumb">
        <span class="lp-crumb lp-crumb--current">My Profile</span>
      </div>
      <h1 class="lp-h1">My Profile</h1>

      @if (user(); as u) {
        <!-- My content — the certificate library lives under My Profile now (mockup
             IA). This is also the only cert entry point on mobile, where the topbar
             and bottom nav carry no Certificates tab. Placed above the profile card.
             SW32: not in the client copy. -->
        @if (!hideCertificates) {
        <nav class="lp-content" aria-label="My content">
          <div class="lp-content__title">My content</div>
          <a class="lp-content__row" routerLink="/profile/certificates">
            <span class="lp-content__ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6" /><path d="M8.2 13.6 7 22l5-2.8L17 22l-1.2-8.4" /></svg>
            </span>
            <span class="lp-content__main">
              <span class="lp-content__label">Certificates</span>
              <span class="lp-content__sub">View and download the certificates you've earned</span>
            </span>
            <span class="lp-content__chevron" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
            </span>
          </a>
        </nav>
        }

        <form [formGroup]="form" (ngSubmit)="onSave()">
          <div class="card">
            <!-- About you (SW32: text only in the client copy, otherwise editable) -->
            @if (viewOnly) {
            <section class="card-section">
              <div class="section-title">About you</div>
              <p class="section-hint">
                Your details are managed by your admin. Contact them to make changes.
              </p>

              <div class="field-grid">
                <div class="field readonly-row">
                  <span class="readonly-label">Full name</span>
                  <span class="readonly-value" data-testid="profile-name">{{ u.name }}</span>
                </div>
                <div class="field readonly-row">
                  <span class="readonly-label">Mobile number</span>
                  @if (u.mobile; as mobile) {
                    <span class="readonly-value" data-testid="profile-mobile">{{ mobile }}</span>
                  } @else {
                    <span class="readonly-value readonly-value--muted" data-testid="profile-mobile">—</span>
                  }
                </div>
              </div>
            </section>
            } @else {
            <section class="card-section">
              <div class="section-title">About you</div>
              <p class="section-hint">Update what your teammates and admins see.</p>

              <div class="field-grid">
                <div class="field">
                  <label class="field-label" for="profile-name">Full name</label>
                  <input
                    id="profile-name"
                    class="form-input"
                    type="text"
                    formControlName="name"
                    autocomplete="name"
                  />
                  @if (nameErrorMsg(); as msg) {
                    <p class="field-error">{{ msg }}</p>
                  }
                </div>

                <div class="field">
                  <label class="field-label" for="profile-mobile"
                    >Mobile number<span class="field-optional">optional</span></label
                  >
                  <input
                    id="profile-mobile"
                    class="form-input"
                    type="tel"
                    inputmode="tel"
                    autocomplete="tel"
                    formControlName="mobile"
                    placeholder="+91 98765 43210"
                  />
                  @if (form.controls.mobile.invalid) {
                    <p class="field-error">Mobile number is invalid.</p>
                  }
                </div>
              </div>
            </section>
            }

            <!-- Workspace details (read-only) -->
            <section class="card-section">
              <div class="section-title">Workspace details</div>
              @if (!viewOnly) {
              <p class="section-hint">
                These details are managed by your admin. Contact them to make changes.
              </p>
              }

              <div class="field-grid">
                @if (numberLabel) {
                <!-- SW38 (client copy): the person's number in place of Email and Employee ID -->
                <div class="field readonly-row">
                  <span class="readonly-label">{{ numberLabel }}</span>
                  @if (u.employeeId; as number) {
                    <span class="readonly-value" data-testid="profile-number">{{ number }}</span>
                  } @else {
                    <span class="readonly-value readonly-value--muted" data-testid="profile-number">—</span>
                  }
                </div>
                } @else {
                <!-- Email -->
                <div class="field readonly-row">
                  <span class="readonly-label">Email</span>
                  <span class="readonly-value" title="Contact your admin to change">
                    {{ u.email }}
                    @if (!viewOnly) {
                    <svg
                      class="readonly-lock"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    }
                  </span>
                </div>
                }

                <!-- Department -->
                <div class="field readonly-row">
                  <span class="readonly-label">Department</span>
                  @if (u.department?.name; as dept) {
                    <span class="readonly-value">{{ dept }}</span>
                  } @else {
                    <span class="readonly-value readonly-value--muted">—</span>
                  }
                </div>

                <!-- Designation -->
                <div class="field readonly-row">
                  <span class="readonly-label">Designation</span>
                  @if (u.designation; as designation) {
                    <span class="readonly-value">{{ designation }}</span>
                  } @else {
                    <span class="readonly-value readonly-value--muted">—</span>
                  }
                </div>

                @if (!numberLabel) {
                <!-- Employee ID -->
                <div class="field readonly-row">
                  <span class="readonly-label">Employee ID</span>
                  @if (u.employeeId; as employeeId) {
                    <span class="readonly-value">{{ employeeId }}</span>
                  } @else {
                    <span class="readonly-value readonly-value--muted">—</span>
                  }
                </div>
                }

                <!-- Roles -->
                <div class="field readonly-row">
                  <span class="readonly-label">Roles</span>
                  <span class="readonly-value">
                    <div class="role-pills">
                      @for (role of sortRoles(u.roles); track role) {
                        <span
                          class="role-pill"
                          [class.role-pill--admin]="rolePillModifier(role) === 'admin'"
                          [class.role-pill--instructor]="rolePillModifier(role) === 'instructor'"
                          >{{ roleLabel(role) }}</span
                        >
                      }
                    </div>
                  </span>
                </div>

                <!-- Password (desktop: inline link-button in the grid). SW17: not for a learner who comes in by SSO. -->
                @if (ownPassword()) {
                <div class="field readonly-row pw-field-desktop">
                  <span class="readonly-label">Password</span>
                  <span class="readonly-value">
                    <a class="change-pw-link" routerLink="/profile/change-password" data-testid="profile-change-password">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                      Change password
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </a>
                  </span>
                </div>
                }
              </div>

              <!-- Password (mobile: full-width tappable row) -->
              @if (ownPassword()) {
              <a class="pw-row-mobile" routerLink="/profile/change-password" data-testid="profile-change-password-mobile">
                <span class="pw-row-mobile__left">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  Change password
                </span>
                <span class="pw-row-mobile__chevron">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </span>
              </a>
              }
              @if (canSwitch()) {
                <!-- BP-2.3: mobile has no user menu, so "Switch workspace" lives here too. -->
                <a class="pw-row-mobile" routerLink="/switch-workspace" data-testid="profile-switch-workspace">
                  <span class="pw-row-mobile__left">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="17 1 21 5 17 9" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><polyline points="7 23 3 19 7 15" /><path d="M21 13v2a4 4 0 0 1-4 4H3" />
                    </svg>
                    Switch workspace
                  </span>
                  <span class="pw-row-mobile__chevron">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </span>
                </a>
              }
            </section>

            <!-- Actions -->
            @if (!viewOnly) {
            <div class="card-footer">
              <button type="button" class="btn-secondary" (click)="onCancel()">Cancel</button>
              <button
                type="submit"
                class="btn-primary"
                [disabled]="!form.dirty || form.invalid || submitting()"
              >
                @if (submitting()) {
                  <span class="btn-spinner"></span>
                  Saving...
                } @else {
                  Save changes
                }
              </button>
            </div>
            }
          </div>
        </form>

        <!-- Mobile-only sign out (mobile topbar has no user menu). -->
        <button type="button" class="btn-secondary pw-signout-mobile" (click)="onSignOut()">
          Sign out
        </button>
      } @else if (loadError()) {
        <div class="lp-error">
          <p>We couldn't load your profile right now.</p>
          <button type="button" class="btn-secondary" (click)="retryLoad()">Try again</button>
        </div>
      } @else {
        <div class="profile-skeleton" aria-busy="true" aria-hidden="true"></div>
      }
    </div>
  `,
  styles: [
    `
      /* Footer primary button: the shared _auth .btn-primary is full-width (auth
         cards); in this card footer it must sit compact beside Cancel. */
      .card-footer .btn-primary {
        width: auto;
        margin-top: 0;
        padding: 0 var(--space-6);
        min-height: 44px;
      }

      /* Password: desktop shows the inline link-button inside the read-only grid;
         mobile swaps it for a full-width tappable row (my-profile-mobile.html). */
      .pw-row-mobile {
        display: none;
      }
      .pw-signout-mobile {
        display: none;
      }

      /* SW32: no hint line between title and grid in the client copy, so keep the gap. */
      @media (min-width: 768px) {
        .section-title + .field-grid {
          margin-top: var(--space-4);
        }
      }

      /* Light placeholder while GET /me resolves — avoids an empty-form flash. */
      .profile-skeleton {
        height: 320px;
        border: 1px solid var(--color-border);
        border-radius: var(--radius-lg);
        background: var(--color-surface-alt);
        animation: profile-skeleton-pulse 1.4s ease-in-out infinite;
      }
      @keyframes profile-skeleton-pulse {
        0%,
        100% {
          opacity: 1;
        }
        50% {
          opacity: 0.55;
        }
      }

      /* Failed initial load — retry box in place of the skeleton. */
      .lp-error {
        text-align: center;
        padding: var(--space-10) var(--space-4);
        color: var(--color-text-muted);
      }
      .lp-error p {
        margin-bottom: var(--space-4);
      }
      .lp-error .btn-secondary {
        width: auto;
      }

      /* My content — drill-down list under the profile card (certificate library). */
      .lp-content {
        margin-top: var(--space-6);
        background: var(--color-surface, #fff);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-lg);
        overflow: hidden;
      }
      .lp-content__title {
        padding: var(--space-4) var(--space-5) var(--space-2);
        font-size: var(--text-sm);
        font-weight: var(--weight-semibold);
        color: var(--color-text-light);
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
      .lp-content__row {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        padding: var(--space-4) var(--space-5);
        border-top: 1px solid var(--color-border);
        color: var(--color-text);
        text-decoration: none;
      }
      .lp-content__row:hover {
        background: var(--color-surface-alt);
      }
      .lp-content__ico {
        display: inline-flex;
        width: 38px;
        height: 38px;
        flex: 0 0 auto;
        align-items: center;
        justify-content: center;
        border-radius: var(--radius-md);
        background: color-mix(in srgb, var(--color-tenant-brand) 12%, #fff);
        color: var(--color-tenant-brand);
      }
      .lp-content__ico svg {
        width: 20px;
        height: 20px;
      }
      .lp-content__main {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .lp-content__label {
        font-size: var(--text-base);
        font-weight: var(--weight-medium);
      }
      .lp-content__sub {
        font-size: var(--text-sm);
        color: var(--color-text-light);
      }
      .lp-content__chevron {
        display: inline-flex;
        color: var(--color-text-light);
        flex: 0 0 auto;
      }
      .lp-content__chevron svg {
        width: 16px;
        height: 16px;
      }

      @media (max-width: 767px) {
        .pw-field-desktop {
          display: none;
        }

        .pw-row-mobile {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin: var(--space-4) calc(-1 * var(--space-5)) calc(-1 * var(--space-5));
          padding: var(--space-4) var(--space-5);
          border-top: 1px solid var(--color-border);
          color: var(--color-text);
          text-decoration: none;
          font-size: var(--text-base);
          font-weight: var(--weight-medium);
        }
        .pw-row-mobile:active {
          background: var(--color-surface-alt);
        }
        .pw-row-mobile__left {
          display: inline-flex;
          align-items: center;
          gap: var(--space-3);
        }
        .pw-row-mobile__left svg {
          width: 16px;
          height: 16px;
          color: var(--color-text-light);
        }
        .pw-row-mobile__chevron {
          display: inline-flex;
          color: var(--color-text-light);
        }
        .pw-row-mobile__chevron svg {
          width: 14px;
          height: 14px;
        }

        /* Split the footer buttons evenly (matches my-profile-mobile.html). */
        .card-footer .btn-secondary,
        .card-footer .btn-primary {
          flex: 1;
        }

        .pw-signout-mobile {
          display: inline-flex;
          width: 100%;
          margin-top: var(--space-4);
        }
      }
    `,
  ],
})
export class ProfileComponent implements CanComponentDeactivate {
  private fb = inject(FormBuilder);
  private meService = inject(MeService);
  private auth = inject(AuthService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);
  private toast = inject(MessageService);
  private destroyRef = inject(DestroyRef);

  /** SW32 (client copy): the page only shows the details; the admin changes them. */
  protected readonly viewOnly = environment.profileViewOnly;
  /** SW32 (client copy): no Certificates card on this page. */
  protected readonly hideCertificates = environment.profileHideCertificates;
  /** SW38 (client copy): the client's name for the person's number; shown in place of Email and Employee ID. */
  protected readonly numberLabel = environment.profileNumberLabel;

  /** Rendered profile; null until GET /me (or the cached /me) resolves. */
  protected readonly user = signal<MeUser | null>(null);
  /** SW17: "Change password" is for a person who has a password (not a learner who comes in by SSO). */
  protected readonly ownPassword = computed(() => hasOwnPassword(this.user()?.roles));
  protected readonly submitting = signal(false);
  /** True when the initial GET /me fails — swaps the skeleton for a retry box. */
  protected readonly loadError = signal(false);

  /** Loaded editable values, used as the diff baseline + Cancel target. */
  private readonly originalValues = signal<{ name: string; mobile: string }>({
    name: '',
    mobile: '',
  });

  // Template-exposed role helpers (profile.models).
  protected readonly roleLabel = roleLabel;
  protected readonly rolePillModifier = rolePillModifier;
  protected readonly sortRoles = sortRoles;

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    mobile: ['', [Validators.pattern(/^\+?[\d\s-]{7,20}$/), Validators.maxLength(20)]],
  });

  /** Mobile "Switch workspace" row, only for people in 2+ workspaces (BP-2.3). */
  protected readonly canSwitch = signal(false);

  constructor() {
    this.loadUser();
    this.auth
      .myWorkspaces()
      .then((list) => this.canSwitch.set(list.length > 1))
      .catch(() => undefined);
  }

  /** Load the profile: prefer the cached /me the shell already holds, else fetch
   *  fresh; a failed fetch surfaces the retry box instead of a stuck skeleton. */
  private loadUser(): void {
    const cached = this.auth.me()?.user ?? null;
    if (cached) {
      this.applyUser(cached);
      return;
    }
    this.loadError.set(false);
    this.meService
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => this.applyUser(r.user),
        error: () => this.loadError.set(true),
      });
  }

  /** Retry after a failed initial load. */
  protected retryLoad(): void {
    this.loadUser();
  }

  private applyUser(u: MeUser): void {
    this.user.set(u);
    this.form.patchValue({ name: u.name, mobile: u.mobile ?? '' });
    this.form.markAsPristine();
    this.originalValues.set({ name: u.name, mobile: u.mobile ?? '' });
  }

  /** Inline message for the name field (client validators + server errors). */
  protected nameErrorMsg(): string | null {
    const c = this.form.controls.name;
    if (c.valid || (!c.dirty && !c.touched)) return null;
    const server = c.getError('server') as string | undefined;
    if (server) return server;
    if (c.hasError('required')) return 'Name is required.';
    if (c.hasError('maxlength')) return 'Name is too long.';
    return null;
  }

  /** Revert to loaded values in place — does NOT navigate (flows.md Flow 2). */
  onCancel(): void {
    this.form.patchValue(this.originalValues());
    this.form.markAsPristine();
  }

  onSave(): void {
    if (this.submitting() || this.form.invalid) return;

    const cur = this.form.getRawValue();
    const orig = this.originalValues();
    const diff: UpdateMeDto = {};
    if (cur.name !== orig.name) diff.name = cur.name.trim();
    if ((cur.mobile || null) !== (orig.mobile || null)) diff.mobile = cur.mobile.trim() || null;

    // Guard against no-op PATCHes (impl-notes §13.10).
    if (Object.keys(diff).length === 0) {
      this.toast.add({ severity: 'info', summary: 'No changes to save.', life: 3000 });
      return;
    }

    this.submitting.set(true);
    this.meService
      .update(diff)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.applyUser(updated);
          this.auth.patchCachedUser(updated); // sync topbar name/avatar
          this.submitting.set(false);
          this.toast.add({ severity: 'success', summary: 'Profile updated', life: 3000 });
        },
        error: (err) => this.handleError(apiError(err)),
      });
  }

  private handleError(e: ApiErrorBody): void {
    this.submitting.set(false);
    switch (e.code) {
      case 'VALIDATION_ERROR': {
        // fieldErrors live under `details` (codebase convention — see
        // reset-password's details.rules); fall back to top-level for backend
        // variance (deferred-items #5).
        const fe = ((e.details?.['fieldErrors'] ?? (e as ValidationErrorBody).fieldErrors) ??
          {}) as Record<string, string>;
        let handled = false;
        if (fe['name'] !== undefined) {
          this.form.controls.name.setErrors({ server: 'Name is required.' });
          this.form.controls.name.markAsTouched();
          handled = true;
        }
        if (fe['mobile'] !== undefined) {
          this.form.controls.mobile.setErrors({ invalid: true });
          this.form.controls.mobile.markAsTouched();
          handled = true;
        }
        if (!handled) {
          this.toast.add({
            severity: 'error',
            summary: 'Something went wrong. Please try again.',
            life: 4000,
          });
        }
        break;
      }
      case 'LEARNER_FIELD_NOT_EDITABLE':
        this.toast.add({
          severity: 'error',
          summary: 'This field cannot be updated by you. Contact your admin.',
          life: 4000,
        });
        break;
      case 'AUTHZ_FORBIDDEN':
        // Deactivation (403) is handled globally by the error interceptor
        // (clears the session, redirects to /login, and toasts). Don't show a
        // local toast here or we'd swallow / duplicate that (M2-LU-135).
        break;
      default:
        this.toast.add({
          severity: 'error',
          summary: 'Something went wrong. Please try again.',
          life: 4000,
        });
    }
  }

  /** Mobile-only: no user menu on the mobile topbar (README rule 24). */
  async onSignOut(): Promise<void> {
    // Navigate FIRST so the dirty-form CanDeactivate guard can prompt before we
    // tear down the session; only sign out once nav resolves true (M2-LU-040).
    const ok = await this.router.navigate(['/login']);
    if (ok) await this.auth.logout();
  }

  /** Native leave prompt on tab close/reload while the form has unsaved edits. */
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.form.dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  canDeactivate(): boolean | Promise<boolean> {
    if (this.form.pristine) return true;
    return this.confirm.confirm({
      title: 'Discard changes?',
      message: 'Your unsaved changes will be lost.',
      confirmLabel: 'Discard',
      cancelLabel: 'Stay',
      severity: 'danger',
    });
  }
}
