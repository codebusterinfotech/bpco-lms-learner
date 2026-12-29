// src/app/features/auth/workspace-picker/workspace-picker.component.ts
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContextService } from '../../../core/tenant/tenant-context.service';
import { apiError } from '../../../core/api/api-error';
import type { TenantOption } from '../../../core/auth/auth.models';
import { brandIcon, displayName } from '../../../core/brand/brand';

/**
 * Workspace picker — central origin only (flows.md Flow 5). Reached from central
 * login when the email matches multiple tenants. The pickerToken + tenants arrive
 * via router navigation state (NEVER localStorage — the token is single-use with
 * a 5-min TTL). A direct load / reload loses that state, so we bounce to /login.
 *
 * Selecting a workspace exchanges the pickerToken for a short-lived exchangeToken
 * and does a full-page navigation to the tenant subdomain's /auth/callback
 * (cross-origin — window.location.href, not the router).
 */
@Component({
  selector: 'app-workspace-picker',
  imports: [RouterLink],
  template: `
    <div class="auth-card auth-card--wide">
      <div class="auth-hero">
        <img class="brand-mark brand-mark--sm" [src]="icon" [alt]="product" width="44" height="44">
        <h1 class="hero-title">Choose your workspace</h1>
        <p class="hero-subtitle">
          You belong to multiple workspaces on {{ product }}. Pick one to continue.
        </p>
        @if (email) {
          <div class="signed-in-as">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            {{ email }}
          </div>
        }
      </div>

      <div class="workspace-list">
        @for (t of tenants; track t.tenantId) {
          <button
            type="button"
            class="workspace-card"
            [class.is-selecting]="selecting() === t.tenantId"
            [style.--tenant-color]="t.primaryColor"
            (click)="onSelect(t)"
          >
            @if (t.tenantLogoUrl) {
              <span class="workspace-logo">
                <img [src]="t.tenantLogoUrl" alt="" />
              </span>
            } @else {
              <span class="workspace-logo" [style.background]="t.primaryColor">
                {{ initial(t.tenantName) }}
              </span>
            }
            <span class="workspace-info">
              <span class="workspace-name">
                {{ t.tenantName }}
                @if (t.status === 'paused') {
                  <span class="workspace-paused">Paused: choose a plan</span>
                }
              </span>
              <span class="workspace-url">{{ t.subdomain }}.{{ tld }}</span>
            </span>
            @if (selecting() === t.tenantId) {
              <span class="workspace-spinner"></span>
            } @else {
              <span class="workspace-chevron">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </span>
            }
          </button>
        }
      </div>

      <div class="bottom-link-wrapper">
        Not your account?<a class="auth-link" routerLink="/login">Use a different email</a>
      </div>
    </div>
  `,
  styles: [
    `
      /* BP-1.7: a paused workspace (only its admins see it). */
      .workspace-paused {
        margin-left: 0.4rem;
        padding: 0 0.45rem;
        border-radius: 999px;
        background: var(--color-warning-soft, #fef3c7);
        color: var(--color-warning, #b45309);
        font-size: 0.6875rem;
        font-weight: 600;
      }
      /* .workspace-name / .workspace-url are block rows in the shared design;
         they live inside a <button> here, so keep them stacked. */
      .workspace-name,
      .workspace-url {
        display: block;
      }
    `,
  ],
})
export class WorkspacePickerComponent implements OnInit {
  /** SW60: the name and icon people see, the client's when one is set. */
  protected readonly product = displayName();
  protected readonly icon = brandIcon();
  private router = inject(Router);
  private authService = inject(AuthService);
  private tenantContext = inject(TenantContextService);
  private toast = inject(MessageService);

  /** Which tenant's card is mid-selection (spinner shown), or null when idle. */
  protected readonly selecting = signal<string | null>(null);

  /** Registrable domain shown under each workspace name, e.g. 'elevityhub.com'. */
  protected readonly tld = this.tenantContext.extractTld();

  // Navigation-state fields — populated in ngOnInit, never persisted.
  protected tenants: TenantOption[] = [];
  protected email?: string;
  private pickerToken = '';

  ngOnInit(): void {
    const state = (this.router.lastSuccessfulNavigation()?.extras?.state ??
      history.state) as {
      pickerToken?: string;
      tenants?: TenantOption[];
      email?: string;
    };

    if (!state?.pickerToken || !state?.tenants?.length) {
      // Direct load / reload: the single-use pickerToken is gone. Back to login.
      this.router.navigate(['/login']);
      return;
    }

    this.pickerToken = state.pickerToken;
    this.tenants = state.tenants;
    this.email = state.email;

    // Consume the single-use secrets from the current history entry so an F5
    // reload can't re-hydrate them (the browser preserves history.state across
    // reloads). Preserve any Angular router keys already in history.state and
    // only null out the sensitive fields; a subsequent reload then reads null
    // and the missing-state guard above bounces back to /login.
    history.replaceState(
      { ...history.state, pickerToken: null, tenants: null, email: null },
      '',
    );
  }

  protected initial(name: string): string {
    return (name.trim().charAt(0) || '?').toUpperCase();
  }

  protected async onSelect(t: TenantOption): Promise<void> {
    this.selecting.set(t.tenantId);
    try {
      const res = await this.authService.workspacePicker(
        this.pickerToken,
        t.tenantId,
      );
      // Cross-origin hop to the tenant subdomain — full-page navigation.
      window.location.href = this.tenantContext.buildTenantUrl(
        res.subdomain,
        `/auth/callback?exchange=${encodeURIComponent(res.exchangeToken)}`,
      );
      // Leave `selecting` set: the page is unloading.
    } catch (err) {
      const e = apiError(err);
      if (e.code === 'AUTH_PICKER_TOKEN_INVALID') {
        this.toast.add({
          severity: 'error',
          summary: 'Selection expired',
          detail: 'Your workspace selection expired. Please log in again.',
          life: 3000,
        });
        setTimeout(() => this.router.navigate(['/login']), 2000);
      } else {
        this.toast.add({
          severity: 'error',
          summary: 'Unable to open workspace',
          detail: 'Unable to access that workspace. Please try a different one.',
          life: 3000,
        });
        this.selecting.set(null); // re-enable the cards so the user can retry
      }
    }
  }
}
