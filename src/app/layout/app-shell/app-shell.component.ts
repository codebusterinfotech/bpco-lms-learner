// src/app/layout/app-shell/app-shell.component.ts
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { NavIconComponent } from './nav-icon.component';

interface NavItem {
  label: string;
  path: string;
  key: string;
  exact?: boolean;
}

/**
 * Authenticated learner app shell (Module 2). Desktop: 248px cream sidebar
 * (Elevity wordmark + content nav + collapse toggle) beside a sticky topbar
 * (indigo workspace pill · bell · user-menu). Mobile: 52px topbar + a 4-tab
 * bottom nav (Home / Courses / Search / Profile). The routed page renders in
 * <router-outlet>. Replaces the Module 1 topbar-only shell.
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NavIconComponent],
  template: `
    <div class="shell" [class.shell--collapsed]="collapsed()">
      <!-- ===== Sidebar (desktop) ===================================== -->
      <aside class="sidebar ui-chrome" [class.is-collapsed]="collapsed()">
        <a class="brand" routerLink="/" aria-label="Elevity Hub home">
          <span class="brand-dot" aria-hidden="true"></span>
          <span class="brand-name">Elevity Hub</span>
        </a>

        <nav class="side-nav" aria-label="Primary">
          @for (item of navItems; track item.path) {
            <a
              class="side-link"
              [routerLink]="item.path"
              routerLinkActive="is-active"
              [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
              [attr.title]="collapsed() ? item.label : null"
            >
              <span class="side-icon"><app-nav-icon [name]="item.key" /></span>
              <span class="side-label">{{ item.label }}</span>
            </a>
          }
        </nav>

        <button
          type="button"
          class="collapse-toggle"
          [attr.aria-label]="collapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
          [attr.aria-expanded]="!collapsed()"
          (click)="collapsed.set(!collapsed())"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      </aside>

      <!-- ===== Main column ========================================== -->
      <div class="main-col">
        <header class="topbar">
          <!-- LEFT: workspace pill -->
          <div class="workspace">
            <span class="workspace-tile" aria-hidden="true">{{ tenantInitial() }}</span>
            <span class="workspace-name">{{ tenantName() }}</span>
          </div>

          <!-- RIGHT: notifications + user menu -->
          <div class="actions">
            <button
              type="button"
              class="icon-btn"
              [attr.aria-label]="unread() ? 'Notifications, ' + unread() + ' unread' : 'Notifications'"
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

            <div class="user">
              <button
                type="button"
                class="user-pill"
                aria-haspopup="menu"
                [attr.aria-expanded]="menuOpen()"
                (click)="toggleMenu()"
              >
                <span class="avatar" aria-hidden="true">{{ initials() }}</span>
                <span class="user-name">{{ user()?.name }}</span>
                <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9" /></svg>
              </button>

              @if (menuOpen()) {
                <div class="menu-backdrop" (click)="closeMenu()"></div>
                <div class="menu" role="menu">
                  <div class="menu-head">
                    <div class="menu-name">{{ user()?.name }}</div>
                    <div class="menu-email">{{ user()?.email }}</div>
                  </div>
                  <a class="menu-item" role="menuitem" routerLink="/profile" (click)="closeMenu()">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                    My Profile
                  </a>
                  <a class="menu-item" role="menuitem" routerLink="/profile/change-password" (click)="closeMenu()">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                    Change Password
                  </a>
                  <div class="menu-divider"></div>
                  <button type="button" class="menu-item" role="menuitem" (click)="onLogout()">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
                    Sign out
                  </button>
                </div>
              }
            </div>
          </div>
        </header>

        <main class="content">
          <router-outlet />
        </main>
      </div>

      <!-- ===== Bottom nav (mobile) ================================== -->
      <nav class="bottom-nav ui-chrome" aria-label="Primary">
        @for (item of bottomNavItems; track item.path) {
          <a
            class="tab"
            [routerLink]="item.path"
            routerLinkActive="is-active"
            [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
          >
            <span class="tab-icon"><app-nav-icon [name]="item.key" /></span>
            <span class="tab-label">{{ item.label }}</span>
          </a>
        }
      </nav>
    </div>
  `,
  styleUrl: './app-shell.component.scss',
})
export class AppShellComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  protected readonly user = this.auth.currentUser;
  protected readonly me = this.auth.me;
  protected readonly unread = this.auth.unreadNotificationCount;

  protected readonly collapsed = signal(false);
  protected readonly menuOpen = signal(false);

  protected readonly navItems: NavItem[] = [
    { label: 'Home', path: '/', key: 'home', exact: true },
    { label: 'My Courses', path: '/courses', key: 'courses' },
    { label: 'Catalog', path: '/catalog', key: 'catalog' },
    { label: 'Certificates', path: '/certificates', key: 'certificates' },
  ];

  protected readonly bottomNavItems: NavItem[] = [
    { label: 'Home', path: '/', key: 'home', exact: true },
    { label: 'Courses', path: '/courses', key: 'courses' },
    { label: 'Search', path: '/search', key: 'search' },
    { label: 'Profile', path: '/profile', key: 'profile' },
  ];

  /** Tenant display name for the workspace pill. */
  protected readonly tenantName = computed(() => {
    const name = this.me()?.tenant?.name?.trim();
    if (name) return name;
    const sub = this.user()?.subdomain;
    if (sub) return sub.charAt(0).toUpperCase() + sub.slice(1);
    return 'Workspace';
  });

  protected readonly tenantInitial = computed(
    () => this.tenantName().charAt(0).toUpperCase() || 'W',
  );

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

  protected onNotifications(): void {
    void this.router.navigate(['/notifications']);
  }

  protected async onLogout(): Promise<void> {
    this.closeMenu();
    await this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
