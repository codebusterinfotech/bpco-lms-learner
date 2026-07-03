// src/app/features/home/home.component.ts
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Authenticated learner shell (Module 1). Renders the persistent topbar
 * (tenant wordmark + notifications bell + profile menu) above the signed-in
 * confirmation body. The full learner home/dashboard arrives in a later module;
 * for now this proves the session-restore path (boot → /auth/refresh → /me →
 * guard allows '') and provides the shell chrome — notification badge and
 * logout — required by the Module 1 DoD (QA M1-LU-043 / 046 / 047).
 */
@Component({
  selector: 'app-home',
  template: `
    <div class="shell">
      <header class="topbar">
        <!-- LEFT: tenant wordmark (brand dot + tenant name) -->
        <div class="brand">
          <span class="brand-dot" aria-hidden="true"></span>
          <span class="brand-name">{{ tenantName() }}</span>
        </div>

        <!-- RIGHT: notifications + profile menu -->
        <div class="actions">
          <button
            type="button"
            class="icon-btn"
            [attr.aria-label]="unread() ? ('Notifications, ' + unread() + ' unread') : 'Notifications'"
            title="Notifications"
            (click)="onNotifications()"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            @if (unread() > 0) {
              <span class="badge" aria-hidden="true">{{ unread() > 99 ? '99+' : unread() }}</span>
            }
          </button>

          <div class="profile">
            <button
              type="button"
              class="avatar"
              aria-label="Account menu"
              title="Account"
              aria-haspopup="menu"
              [attr.aria-expanded]="menuOpen()"
              (click)="toggleMenu()"
            >
              {{ initials() }}
            </button>

            @if (menuOpen()) {
              <!-- transparent full-screen catcher: outside click closes the menu -->
              <div class="menu-backdrop" (click)="closeMenu()"></div>
              <div class="menu" role="menu">
                <div class="menu-head">
                  <div class="menu-name">{{ user()?.name }}</div>
                  <div class="menu-email">{{ user()?.email }}</div>
                </div>
                <button type="button" class="menu-item" role="menuitem" (click)="onLogout()">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                  Log out
                </button>
              </div>
            }
          </div>
        </div>
      </header>

      <main class="home">
        <span class="dot"></span>
        <h1>You're signed in</h1>
        @if (user()) {
          <p>Welcome back, {{ user()!.name }} · {{ user()!.email }}</p>
          <p class="muted">Workspace: {{ user()!.subdomain }}</p>
        }
        <p class="muted">The learner home screen arrives in a later module.</p>
      </main>
    </div>
  `,
  styles: [
    `
      .shell {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        background: var(--color-bg);
      }

      /* === Topbar ============================================================ */
      .topbar {
        position: sticky;
        top: 0;
        z-index: 10;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-4);
        padding: var(--space-3) var(--space-6);
        background: var(--color-surface);
        border-bottom: 1px solid var(--color-border);
      }

      .brand {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        min-width: 0; /* allow the name to truncate */
      }
      .brand-dot {
        width: 10px;
        height: 10px;
        border-radius: var(--radius-full);
        background: var(--color-tenant-brand);
        flex-shrink: 0;
      }
      .brand-name {
        font-size: var(--text-base);
        font-weight: var(--weight-semibold);
        color: var(--color-text);
        letter-spacing: -0.01em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .actions {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        flex-shrink: 0;
      }

      /* === Notifications bell ================================================ */
      .icon-btn {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 40px;
        height: 40px;
        border: none;
        border-radius: var(--radius-full);
        background: transparent;
        color: var(--color-text-muted);
        cursor: pointer;
        transition:
          background var(--transition-base),
          color var(--transition-base);
      }
      .icon-btn:hover {
        background: var(--color-surface-alt);
        color: var(--color-text);
      }
      .icon-btn svg {
        width: 20px;
        height: 20px;
      }
      .badge {
        position: absolute;
        top: 3px;
        right: 3px;
        min-width: 18px;
        height: 18px;
        padding: 0 4px;
        box-sizing: border-box;
        border-radius: var(--radius-full);
        background: var(--color-danger);
        color: #fff;
        font-size: 0.6875rem;
        font-weight: var(--weight-bold);
        line-height: 14px;
        text-align: center;
        border: 2px solid var(--color-surface);
      }

      /* === Profile menu ===================================================== */
      .profile {
        position: relative;
      }
      .avatar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        border: none;
        border-radius: var(--radius-full);
        background: var(--color-tenant-brand);
        color: #fff;
        font-size: var(--text-sm);
        font-weight: var(--weight-semibold);
        letter-spacing: 0.02em;
        cursor: pointer;
        transition:
          box-shadow var(--transition-base),
          transform var(--transition-fast);
      }
      .avatar:hover {
        box-shadow: 0 0 0 3px var(--color-tenant-brand-ring);
      }
      .avatar:active {
        transform: scale(0.96);
      }

      .menu-backdrop {
        position: fixed;
        inset: 0;
        z-index: var(--z-dropdown);
        background: transparent;
      }
      .menu {
        position: absolute;
        top: calc(100% + var(--space-2));
        right: 0;
        z-index: var(--z-dropdown);
        min-width: 224px;
        background: var(--color-surface);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
        box-shadow: var(--shadow-lg);
        overflow: hidden;
        animation: menu-in 120ms ease-out;
      }
      @keyframes menu-in {
        from {
          opacity: 0;
          transform: translateY(-4px);
        }
        to {
          opacity: 1;
          transform: none;
        }
      }
      .menu-head {
        padding: var(--space-3) var(--space-4);
        border-bottom: 1px solid var(--color-border);
      }
      .menu-name {
        font-size: var(--text-base);
        font-weight: var(--weight-semibold);
        color: var(--color-text);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .menu-email {
        margin-top: 2px;
        font-size: var(--text-sm);
        color: var(--color-text-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .menu-item {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        width: 100%;
        padding: var(--space-3) var(--space-4);
        border: none;
        background: transparent;
        font-family: inherit;
        font-size: var(--text-base);
        color: var(--color-text);
        text-align: left;
        cursor: pointer;
        transition: background var(--transition-base);
      }
      .menu-item:hover {
        background: var(--color-surface-alt);
      }
      .menu-item svg {
        width: 16px;
        height: 16px;
        color: var(--color-text-muted);
        flex-shrink: 0;
      }

      /* === Signed-in body =================================================== */
      .home {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--space-3);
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

      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }

      @media (max-width: 767px) {
        .topbar {
          padding: var(--space-3) var(--space-4);
        }
        .menu {
          min-width: 208px;
        }
      }
    `,
  ],
})
export class HomeComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  protected readonly user = this.auth.currentUser;
  protected readonly me = this.auth.me;
  protected readonly unread = this.auth.unreadNotificationCount;

  protected readonly menuOpen = signal(false);

  /** Wordmark label: tenant display name → capitalized subdomain → product name. */
  protected readonly tenantName = computed(() => {
    const name = this.me()?.tenant?.name?.trim();
    if (name) return name;
    const sub = this.user()?.subdomain;
    if (sub) return sub.charAt(0).toUpperCase() + sub.slice(1);
    return 'Elevity Hub';
  });

  /** Avatar initials from the user's name (falls back to their email initial). */
  protected readonly initials = computed(() => {
    const name = this.user()?.name?.trim();
    if (name) {
      const parts = name.split(/\s+/);
      const first = parts[0]?.[0] ?? '';
      const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? '') : '';
      const out = (first + last).toUpperCase();
      if (out) return out;
    }
    const email = this.user()?.email;
    return email ? email[0].toUpperCase() : '?';
  });

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  protected closeMenu(): void {
    this.menuOpen.set(false);
  }

  /**
   * Notifications feed is owned by Module 10; there is no /notifications route
   * yet, so this navigation currently falls back to home via the wildcard.
   * Kept as a no-crash placeholder wired to the real target.
   */
  protected onNotifications(): void {
    void this.router.navigate(['/notifications']);
  }

  /** logout() clears the local session + reverts the tenant brand, then we bounce to login. */
  protected async onLogout(): Promise<void> {
    this.closeMenu();
    await this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
