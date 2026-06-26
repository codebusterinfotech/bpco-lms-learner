// src/app/features/home/home.component.ts
import { Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Authenticated landing placeholder. Confirms the session-restore path works
 * (app boot → /auth/refresh → /me → guard allows '') before the real learner
 * home/dashboard is built in a later module.
 */
@Component({
  selector: 'app-home',
  template: `
    <main class="home">
      <span class="dot"></span>
      <h1>You're signed in</h1>
      @if (user()) {
        <p>Welcome back, {{ user()!.name }} · {{ user()!.email }}</p>
        <p class="muted">Workspace: {{ user()!.subdomain }}</p>
      }
      <p class="muted">The learner home screen arrives in a later module.</p>
    </main>
  `,
  styles: [
    `
      .home {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--space-3);
        padding: var(--space-8);
        text-align: center;
        background: var(--color-bg);
      }
      .dot {
        width: 14px;
        height: 14px;
        border-radius: var(--radius-full);
        background: var(--color-tenant-brand);
      }
      h1 {
        font-size: var(--text-xl);
        color: var(--color-text);
      }
      p {
        margin: 0;
        color: var(--color-text);
      }
      .muted {
        color: var(--color-text-muted);
        font-size: var(--text-sm);
      }
    `,
  ],
})
export class HomeComponent {
  private auth = inject(AuthService);
  protected readonly user = this.auth.currentUser;
}
