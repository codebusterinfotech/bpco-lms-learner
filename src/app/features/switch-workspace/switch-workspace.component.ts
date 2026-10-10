// src/app/features/switch-workspace/switch-workspace.component.ts
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/tenant/tenant-context.service';
import type { MyWorkspace } from '../../core/auth/auth.models';

/**
 * Switch workspace — `/switch-workspace` (BP-2.3, DEC-20, DEC-23 rule 6).
 * Lists the person's other open workspaces; picking one gets a one-time token
 * and hops to that workspace's /auth/callback, already signed in (no password).
 * The admin app links here too (same host, full-page load).
 */
@Component({
  selector: 'app-switch-workspace',
  imports: [RouterLink],
  template: `
    <div class="lp">
      <h1 class="lp-h1">Switch workspace</h1>

      @if (state() === 'loading') {
        <div class="spinner-wrapper"><div class="spinner"></div></div>
      } @else if (state() === 'error') {
        <div class="auth-alert" role="alert">
          <div class="auth-alert-text">{{ error() }}</div>
        </div>
      } @else {
        <div class="workspace-list" data-testid="switch-list">
          @for (w of workspaces(); track w.tenantId) {
            <button
              type="button"
              class="workspace-card"
              [class.is-selecting]="selecting() === w.tenantId"
              [class.is-current]="w.current"
              [disabled]="w.current || !!selecting()"
              [style.--tenant-color]="w.primaryColor"
              (click)="onSelect(w)"
            >
              @if (w.tenantLogoUrl) {
                <span class="workspace-logo"><img [src]="w.tenantLogoUrl" alt="" /></span>
              } @else {
                <span class="workspace-logo" [style.background]="w.primaryColor">{{ initial(w.tenantName) }}</span>
              }
              <span class="workspace-info">
                <span class="workspace-name">
                  {{ w.tenantName }}
                  @if (w.current) {
                    <span class="workspace-tag">Current</span>
                  } @else if (w.status === 'paused') {
                    <span class="workspace-tag workspace-tag--paused">Paused</span>
                  }
                </span>
                <span class="workspace-url">{{ w.subdomain }}.{{ tld }}</span>
              </span>
              @if (selecting() === w.tenantId) {
                <span class="workspace-spinner"></span>
              }
            </button>
          }
        </div>
        <p class="switch-back"><a class="auth-link" routerLink="/">Stay in this workspace</a></p>
      }
    </div>
  `,
  styles: [
    `
      .workspace-list {
        max-width: 560px;
      }
      .workspace-name,
      .workspace-url {
        display: block;
      }
      .workspace-card.is-current {
        cursor: default;
        opacity: 0.75;
      }
      .workspace-tag {
        margin-left: 0.4rem;
        padding: 0 0.45rem;
        border-radius: 999px;
        background: var(--color-primary-soft, #e0e7ff);
        color: var(--color-primary, #4338ca);
        font-size: 0.6875rem;
        font-weight: 600;
      }
      .workspace-tag--paused {
        background: var(--color-warning-soft, #fef3c7);
        color: var(--color-warning, #b45309);
      }
      .switch-back {
        margin-top: 1rem;
      }
    `,
  ],
})
export class SwitchWorkspaceComponent implements OnInit {
  private auth = inject(AuthService);
  private tenant = inject(TenantContextService);

  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal('');
  protected readonly workspaces = signal<MyWorkspace[]>([]);
  protected readonly selecting = signal<string | null>(null);
  protected readonly tld = this.tenant.extractTld();

  async ngOnInit(): Promise<void> {
    try {
      // Current one first, then the rest as the API sorts them (by name).
      const list = await this.auth.myWorkspaces();
      this.workspaces.set([...list.filter((w) => w.current), ...list.filter((w) => !w.current)]);
      this.state.set('ready');
    } catch {
      this.error.set('Could not load your workspaces. Please try again.');
      this.state.set('error');
    }
  }

  protected initial(name: string): string {
    return (name.trim().charAt(0) || '?').toUpperCase();
  }

  protected async onSelect(w: MyWorkspace): Promise<void> {
    if (w.current) return;
    this.selecting.set(w.tenantId);
    try {
      const res = await this.auth.switchWorkspace(w.tenantId);
      // Cross-origin hop to the other workspace: full-page navigation.
      window.location.href = this.tenant.buildTenantUrl(
        res.subdomain,
        `/auth/callback?exchange=${encodeURIComponent(res.exchangeToken)}`,
      );
    } catch {
      this.selecting.set(null);
      this.error.set('That workspace is not available to you any more.');
      this.state.set('error');
    }
  }
}
