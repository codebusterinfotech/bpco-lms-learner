// src/app/layout/app-shell/app-shell.component.ts
import { NgTemplateOutlet } from '@angular/common';
import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { ADMIN_APP_ROLES, adminAppUrl } from '../../core/auth/auth.guard';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { hasOwnPassword } from '../../core/auth/sso';
import { displayName } from '../../core/brand/brand';
import { LearnerApiClient } from '../../features/learn/data/learner-api.client';
import { NotificationsBellComponent } from '../../features/learn/notifications/notifications-bell.component';
import { NavIconComponent } from './nav-icon.component';

interface NavItem {
  label: string;
  path: string;
  key: string;
  exact?: boolean;
  /** M5 placeholder with no route yet — rendered greyed with a "Soon" pill. */
  disabled?: boolean;
  /**
   * Optional count-pill on the desktop sidebar. Resolved to a live number via
   * {@link AppShellComponent.badgeCount} — `'activeCourses'` reads the learner's
   * active-enrolment total. Desktop-only; the mobile bottom nav stays clean.
   */
  badgeKey?: 'activeCourses';
  /** Not active under this path (Profile while Certificates has its own item). */
  notUnder?: string;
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
  imports: [
    NgTemplateOutlet,
    RouterOutlet,
    RouterLink,
    NavIconComponent,
    NotificationsBellComponent,
  ],
  template: `
    <div class="shell" [class.shell--collapsed]="collapsed()" [class.shell--immersive]="isImmersive()" [class.shell--lesson]="isLessonPage()">
      <!-- ===== Sidebar (desktop) ===================================== -->
      <aside class="sidebar ui-chrome" [class.is-collapsed]="collapsed()">
        <a class="brand" routerLink="/" [attr.aria-label]="appName + ' home'">
          <span class="brand-dot" aria-hidden="true"></span>
          <span class="brand-name">{{ appName }}</span>
        </a>

        <ng-template #sideLink let-item>
          @if (item.disabled) {
            <span
              class="side-link side-link--disabled"
              aria-disabled="true"
              [attr.title]="collapsed() ? item.label : null"
            >
              <span class="side-icon"><app-nav-icon [name]="item.key" /></span>
              <span class="side-label">{{ item.label }}</span>
              <span class="side-soon">Soon</span>
            </span>
          } @else {
            <a
              class="side-link"
              [routerLink]="item.path"
              [class.is-active]="isItemActive(item)"
              [attr.aria-current]="isItemActive(item) ? 'page' : null"
              [attr.title]="collapsed() ? item.label : null"
            >
              <span class="side-icon"><app-nav-icon [name]="item.key" /></span>
              <span class="side-label">{{ item.label }}</span>
              @if (badgeCount(item); as count) {
                <span class="side-badge" aria-hidden="true">{{ count }}</span>
              }
            </a>
          }
        </ng-template>

        <nav class="side-nav" aria-label="Primary">
          @for (item of navItems(); track item.path) {
            <ng-container [ngTemplateOutlet]="sideLink" [ngTemplateOutletContext]="{ $implicit: item }" />
          }

          <div class="side-section-label">Settings</div>
          @for (item of settingsNavItems(); track item.path) {
            <ng-container [ngTemplateOutlet]="sideLink" [ngTemplateOutletContext]="{ $implicit: item }" />
          }
        </nav>

        @if (canOpenAdmin()) {
          <a
            class="side-link side-switch"
            [href]="adminUrl"
            [attr.title]="collapsed() ? 'Switch to admin' : null"
            data-testid="switch-to-admin"
          >
            <span class="side-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><polyline points="7 23 3 19 7 15" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></svg>
            </span>
            <span class="side-label">Switch to admin</span>
          </a>
        }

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
            <!-- Phones have no sidebar, so the switch sits here. -->
            @if (canOpenAdmin()) {
              <a class="topbar-switch" [href]="adminUrl" data-testid="switch-to-admin-mobile">Switch to admin</a>
            }
            <app-notifications-bell />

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
                <div class="menu-backdrop" aria-hidden="true" (click)="closeMenu()"></div>
                <div class="menu" role="menu">
                  <div class="menu-head">
                    <div class="menu-name">{{ user()?.name }}</div>
                    @if (!numberLabel) {
                      <div class="menu-email">{{ user()?.email }}</div>
                    } @else if (me()?.user?.employeeId; as number) {
                      <div class="menu-email" data-testid="menu-number">{{ numberLabel }}: {{ number }}</div>
                    }
                  </div>
                  <a class="menu-item" role="menuitem" routerLink="/profile" (click)="closeMenu()">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                    My Profile
                  </a>
                  @if (ownPassword()) {
                    <a class="menu-item" role="menuitem" routerLink="/profile/change-password" (click)="closeMenu()" data-testid="menu-change-password">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                      Change Password
                    </a>
                  }
                  @if (canSwitch()) {
                    <a class="menu-item" role="menuitem" routerLink="/switch-workspace" (click)="closeMenu()" data-testid="menu-switch-workspace">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><polyline points="7 23 3 19 7 15" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></svg>
                      Switch workspace
                    </a>
                  }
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
        @for (item of bottomNavItems(); track item.path) {
          <a
            class="tab"
            [routerLink]="item.path"
            [class.is-active]="isBottomTabActive(item)"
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
  /** SW4: the name in the sidebar, the client's when one is set. */
  protected readonly appName = displayName();
  private router = inject(Router);
  private api = inject(LearnerApiClient);

  protected readonly user = this.auth.currentUser;
  /** SW42 (client copy): the client's name for the person's number; the menu shows it in place of the email. */
  protected readonly numberLabel = environment.profileNumberLabel;
  protected readonly me = this.auth.me;

  protected readonly collapsed = signal(false);
  protected readonly menuOpen = signal(false);

  /**
   * Active-enrolment count for the "My Courses" sidebar pill (mockup L01).
   * Fetched once on shell init off the paginated total (respecting the
   * `status: ['active']` filter); stays `undefined` until resolved and on any
   * failure so the badge simply never renders — it must never block the shell.
   */
  protected readonly activeCourseCount = signal<number | undefined>(undefined);

  /** "Switch workspace" shows only for people in 2+ workspaces (BP-2.3). Best effort. */
  protected readonly canSwitch = signal(false);

  /** "Switch to admin": for roles the admin app lets in. A full-page load, as it is a separate build. */
  protected readonly canOpenAdmin = computed(() =>
    (this.user()?.roles ?? []).some((r) => ADMIN_APP_ROLES.includes(r)),
  );
  protected readonly adminUrl = adminAppUrl();

  /** SW17: "Change Password" is for a person who has a password (not a learner who comes in by SSO). */
  protected readonly ownPassword = computed(() => hasOwnPassword(this.user()?.roles));

  constructor() {
    this.auth
      .myWorkspaces()
      .then((list) => this.canSwitch.set(list.length > 1))
      .catch(() => {
        /* Menu chrome only: on failure the item stays hidden. */
      });
    void this.api.getNav().then((n) => {
      this.showCertificates.set(n.show_certificates);
      this.showTeam.set(n.show_team === true);
    });
    this.api
      .getMyCourses({ status: ['active'] })
      .then((res) => this.activeCourseCount.set(res.pagination.total))
      .catch(() => {
        /* Badge is best-effort chrome — swallow errors, leave it hidden. */
      });
  }

  /**
   * Resolves an item's optional sidebar badge to a live count. Reading the
   * signal here keeps the pill reactive under OnPush/zoneless — no manual CD.
   * Returns `undefined` (→ pill hidden) for items with no `badgeKey` and while
   * the count is unresolved; a `0` also renders nothing (the `@if` is falsy).
   */
  protected badgeCount(item: NavItem): number | undefined {
    if (item.badgeKey === 'activeCourses') return this.activeCourseCount();
    return undefined;
  }

  /**
   * Immersive routes (lesson runtime, quiz) render their own chrome: the shared
   * topbar is hidden on all widths and the mobile bottom nav is hidden too. The
   * desktop sidebar stays (L03 keeps the global nav beside the curriculum pane).
   */
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly isImmersive = computed(() => {
    const u = this.currentUrl();
    return u.includes('/lessons/') || u.includes('/quiz') || u.endsWith('/complete');
  });
  /**
   * The lesson page itself (not its /quiz child). On tablets (768-1023px) it uses
   * the phone layout, so the shell hides the sidebar there and gives it full height.
   */
  protected readonly isLessonPage = computed(() => /\/lessons\/[^/?#]+(?:[?#]|$)/.test(this.currentUrl()));

  /**
   * "Certificates" only when it is of use (user 2026-11-14): the API says the workspace has
   * certificates on and the learner holds one or has a course that gives one.
   */
  protected readonly showCertificates = signal(false);
  /** SW52, SW70: "Karyakar" only for a person who has somebody below, by designation and place (the API says so). */
  protected readonly showTeam = signal(false);
  private readonly teamItem: NavItem = { label: 'Karyakar', path: '/team', key: 'team' };
  /** SW71: the numbers of the same people. */
  private readonly reportItem: NavItem = { label: 'Report', path: '/report', key: 'report' };
  private readonly certItem: NavItem = { label: 'Certificates', path: '/profile/certificates', key: 'certificates' };

  protected readonly navItems = computed<NavItem[]>(() => [
    { label: 'Home', path: '/', key: 'home', exact: true },
    { label: 'My Courses', path: '/courses', key: 'courses', badgeKey: 'activeCourses' },
    // Browse (/catalog) is hidden: it is only a "Coming soon" page, learners cannot pick courses yet (user 2026-11-14).
    // { label: 'Browse', path: '/catalog', key: 'browse' },
    ...(this.showTeam() ? [this.teamItem, this.reportItem] : []),
    ...(this.showCertificates() ? [this.certItem] : []),
    // Activity (weekly-activity chart / learning streak) is hidden until it has
    // an endpoint and an M5 route — restore the line below when the page lands.
    // { label: 'Activity', path: '/activity', key: 'activity', disabled: true },
  ]);

  /**
   * Settings group (mockup IA). Certificates also live under My Profile; when they have
   * their own item, Profile stays unlit on the certificates pages.
   * Preferences (notification preferences, PRD §23.5) is hidden until its M5 route exists.
   */
  protected readonly settingsNavItems = computed<NavItem[]>(() => [
    { label: 'My Profile', path: '/profile', key: 'profile', notUnder: this.showCertificates() ? '/profile/certificates' : undefined },
    // { label: 'Preferences', path: '/preferences', key: 'preferences', disabled: true },
  ]);

  protected readonly bottomNavItems = computed<NavItem[]>(() => [
    { label: 'Home', path: '/', key: 'home', exact: true },
    { label: 'Courses', path: '/courses', key: 'courses' },
    // Search (/search) is hidden: only a "Coming soon" page (user 2026-11-14). Certificates takes its place when of use.
    // { label: 'Search', path: '/search', key: 'search' },
    ...(this.showTeam() ? [this.teamItem, this.reportItem] : []),
    ...(this.showCertificates() ? [{ ...this.certItem, label: 'Certificates' }] : []),
    { label: 'Profile', path: '/profile', key: 'profile', notUnder: this.showCertificates() ? '/profile/certificates' : undefined },
  ]);

  /** Segment-prefix URL match mirroring routerLinkActive's default/exact behavior. */
  private urlMatches(url: string, path: string, exact: boolean): boolean {
    const clean = url.split('?')[0].split('#')[0];
    if (exact) return clean === path;
    if (path === '/') return clean === '/';
    return clean === path || clean.startsWith(path + '/');
  }

  /** Active state for a sidebar item or bottom-nav tab (segment-prefix match). */
  protected isItemActive(item: NavItem): boolean {
    const url = this.currentUrl();
    if (item.notUnder && this.urlMatches(url, item.notUnder, false)) return false;
    return this.urlMatches(url, item.path, item.exact ?? false);
  }
  protected isBottomTabActive(item: NavItem): boolean {
    return this.isItemActive(item);
  }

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

  /** OP95: Escape closes the account menu, as tapping outside it does. */
  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.menuOpen()) this.closeMenu();
  }

  protected async onLogout(): Promise<void> {
    this.closeMenu();
    // Navigate FIRST so a dirty-form CanDeactivate guard can prompt before we
    // tear down the session (M2-LU-040). Only sign out once nav resolves true.
    const ok = await this.router.navigate(['/login']);
    if (ok) await this.auth.logout();
  }
}
