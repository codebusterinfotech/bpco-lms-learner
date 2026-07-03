// src/app/features/home/home.component.ts
import { Component, OnInit, inject } from '@angular/core';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Learner home body. Renders inside the app shell (which owns the sidebar /
 * topbar / bottom nav), so this is just the page content. The full learner
 * dashboard arrives in a later module; for now it proves the session-restore
 * path and shows the one-time welcome toast set by the accept-invite flow
 * (impl-notes §8 — read-then-clear from sessionStorage).
 */
@Component({
  selector: 'app-home',
  template: `
    <div class="home">
      <span class="dot" aria-hidden="true"></span>
      <h1>You're signed in</h1>
      @if (user(); as u) {
        <p>Welcome back, {{ u.name }}</p>
        <p class="muted">{{ u.email }}</p>
      }
      <p class="muted">Your learner dashboard arrives in a later module.</p>
    </div>
  `,
  styles: [
    `
      .home {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--space-3);
        min-height: 60vh;
        padding: var(--space-8);
        text-align: center;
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
export class HomeComponent implements OnInit {
  private auth = inject(AuthService);
  private toast = inject(MessageService);

  protected readonly user = this.auth.currentUser;

  ngOnInit(): void {
    // One-time welcome toast after accept-invite auto-login. Read-then-clear so
    // it never re-shows on subsequent visits (pitfall 13.7).
    const welcome = sessionStorage.getItem('welcomeToast');
    if (welcome) {
      sessionStorage.removeItem('welcomeToast');
      this.toast.add({ severity: 'success', summary: welcome, life: 5000 });
    }
  }
}
