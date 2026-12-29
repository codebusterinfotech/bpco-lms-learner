// src/app/features/auth/workspace-unavailable/workspace-unavailable.component.ts
import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { displayName } from '../../../core/brand/brand';

/**
 * Workspace paused / suspended — `/workspace-unavailable?reason=paused|suspended`
 * (BP-1.7, DEC-3, DEC-16). Shown when the API refuses a signed-in learner
 * because of the workspace status. No menu: the message and "Sign out".
 */
@Component({
  selector: 'app-workspace-unavailable',
  template: `
    <div class="auth-card">
      <div class="status-icon status-icon--warn" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="10" y1="15" x2="10" y2="9"/><line x1="14" y1="15" x2="14" y2="9"/></svg>
      </div>
      @if (suspended) {
        <h1 class="page-title">This workspace is suspended</h1>
        <p class="page-body">This workspace is suspended. Contact {{ product }} support.</p>
      } @else {
        <h1 class="page-title">This workspace is paused</h1>
        <p class="page-body">This workspace is paused. Please contact your company admin.</p>
      }
      <button type="button" class="btn-primary" (click)="signOut()">Sign out</button>
    </div>
  `,
  styles: [
    `
      .status-icon--warn {
        background: var(--color-warning-soft, #fef3c7);
        color: var(--color-warning, #b45309);
      }
    `,
  ],
})
export class WorkspaceUnavailableComponent {
  /** SW60: the name people see. */
  protected readonly product = displayName();
  private auth = inject(AuthService);
  private router = inject(Router);
  protected readonly suspended = inject(ActivatedRoute).snapshot.queryParamMap.get('reason') === 'suspended';

  async signOut(): Promise<void> {
    await this.auth.logout();
    void this.router.navigate(['/login'], { replaceUrl: true });
  }
}
