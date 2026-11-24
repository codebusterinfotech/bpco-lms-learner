// src/app/features/learn/notifications/notifications-bell.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { LearnerApiClient } from '../data/learner-api.client';
import type { Notification } from '../models/learner.models';
import { RelativeTimePipe } from '../shared/pipes/relative-time.pipe';

/** OP119: coming back to the tab fetches again only if the last fetch is at least this old. */
export const REFETCH_AFTER_MS = 30_000;

/**
 * Notification bell + dropdown (M4 §6). Fetches on mount for an accurate badge,
 * opens a panel with the list (unread tinted + dot), "mark all read", and per-
 * item read-then-navigate to action_url. Icon + accent derive from event_key.
 * No dedicated mockup — follows the app-shell's existing user-menu dropdown.
 */
@Component({
  selector: 'app-notifications-bell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RelativeTimePipe],
  template: `
    <div class="nb">
      <button
        type="button"
        class="icon-btn"
        [attr.aria-label]="unread() ? 'Notifications, ' + unread() + ' unread' : 'Notifications'"
        [attr.aria-expanded]="open()"
        (click)="toggle()"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        @if (unread() > 0) { <span class="badge" aria-hidden="true">{{ unread() > 99 ? '99+' : unread() }}</span> }
      </button>

      @if (open()) {
        <div class="nb-backdrop" aria-hidden="true" (click)="close()"></div>
        <div class="nb-panel" role="dialog" aria-label="Notifications">
          <div class="nb-head">
            <span class="nb-title">Notifications</span>
            <span class="nb-head-actions">
              @if (unread() > 0) { <button type="button" class="nb-markall" (click)="markAll()">Mark all read</button> }
              <button type="button" class="nb-close" (click)="close()" aria-label="Close notifications">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </span>
          </div>

          @if (markError()) { <div class="nb-error" role="alert">{{ markError() }}</div> }
          <div class="nb-list">
            @if (loading() && items().length === 0) {
              <div class="nb-empty">Loading…</div>
            } @else if (items().length === 0) {
              <div class="nb-empty">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
                <p>You're all caught up</p>
              </div>
            } @else {
              @for (n of items(); track n.id) {
                <button type="button" class="nb-item" [class.nb-item--unread]="!n.is_read" (click)="onClick(n)">
                  <span class="nb-item-ico" [class]="'accent-' + accent(n)">{{ glyph(n) }}</span>
                  <span class="nb-item-body">
                    <span class="nb-item-title">{{ n.title }}</span>
                    <span class="nb-item-text">{{ n.body }}</span>
                    <span class="nb-item-time">{{ n.created_at | relativeTime }}</span>
                  </span>
                  @if (!n.is_read) { <span class="nb-item-dot" aria-hidden="true"></span> }
                </button>
              }
            }
          </div>
        </div>
      }

      @if (selected(); as n) {
        <div class="nb-modal-backdrop" aria-hidden="true" (click)="closeDetail()"></div>
        <div class="nb-modal" role="dialog" aria-modal="true" aria-label="Notification detail">
          <div class="nb-modal-head">
            <span class="nb-modal-ico" [class]="'accent-' + accent(n)">{{ glyph(n) }}</span>
            <button type="button" class="nb-modal-close" (click)="closeDetail()" aria-label="Close">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
            </button>
          </div>
          <h3 class="nb-modal-title">{{ n.title }}</h3>
          <span class="nb-modal-time">{{ n.created_at | relativeTime }}</span>
          <p class="nb-modal-body">{{ n.body }}</p>
          <div class="nb-modal-actions">
            <button type="button" class="nb-modal-btn nb-modal-btn--ghost" (click)="closeDetail()">Close</button>
            @if (n.action_url) {
              <button type="button" class="nb-modal-btn nb-modal-btn--primary" (click)="goToAction(n)">{{ actionLabel(n) }}</button>
            }
          </div>
        </div>
      }
    </div>
  `,
  styleUrl: './notifications-bell.component.scss',
})
export class NotificationsBellComponent {
  private readonly api = inject(LearnerApiClient);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);

  protected readonly open = signal(false);
  protected readonly loading = signal(false);
  protected readonly items = signal<Notification[]>([]);
  /** The notification whose detail modal is open (null = closed). */
  protected readonly selected = signal<Notification | null>(null);
  private readonly fetched = signal(false);
  /** OP115 (2a): the server's unread count for ALL learner notices, not only the 25 loaded. */
  private readonly serverUnread = signal(0);
  /** OP115 (2a): "Mark all read" failed; the notices are unread again and this says so. */
  protected readonly markError = signal<string | null>(null);
  private lastFetch = 0;
  private inFlight: Promise<void> | null = null;
  /** Badge count: the server's unread count once loaded, else seed from /me's
   *  unreadNotificationCount (M1-LU-043). */
  protected readonly unread = computed(() =>
    this.fetched() ? this.serverUnread() : this.auth.unreadNotificationCount(),
  );

  constructor() {
    void this.fetch();
    // OP119 (1a): no open connection and no timer. The list is fetched again when the bell is
    // opened and when the learner comes back to the tab, so an idle learner costs the server nothing.
    if (typeof document !== 'undefined') {
      const onVisible = () => {
        if (document.visibilityState === 'visible' && Date.now() - this.lastFetch >= REFETCH_AFTER_MS) void this.fetch();
      };
      document.addEventListener('visibilitychange', onVisible);
      inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', onVisible));
    }
  }

  /** Load the latest notices + the true unread count. One request at a time; failures keep what we have. */
  private fetch(): Promise<void> {
    if (this.inFlight) return this.inFlight;
    this.loading.set(true);
    this.inFlight = (async () => {
      try {
        const res = await this.api.getNotifications();
        this.items.set(res.data);
        this.serverUnread.set(res.unread_count ?? res.data.filter((n) => !n.is_read).length);
        this.fetched.set(true);
        this.lastFetch = Date.now();
      } catch {
        // keep whatever we have; badge stays at last known value
      } finally {
        this.loading.set(false);
        this.inFlight = null;
      }
    })();
    return this.inFlight;
  }

  protected toggle(): void {
    const next = !this.open();
    this.open.set(next);
    if (next) {
      this.markError.set(null);
      void this.fetch(); // OP119: always fresh when opened; the old list stays visible meanwhile
    }
  }
  protected close(): void { this.open.set(false); }

  protected async markAll(): Promise<void> {
    const before = { items: this.items(), unread: this.serverUnread() };
    this.markError.set(null);
    this.items.update((list) => list.map((n) => ({ ...n, is_read: true })));
    this.serverUnread.set(0);
    try {
      const res = await this.api.markAllNotificationsRead();
      this.serverUnread.set(res?.unread_count ?? 0);
    } catch {
      // OP115 (2a): never pretend. Put the unread state back and say so.
      this.items.set(before.items);
      this.serverUnread.set(before.unread);
      this.markError.set('Could not mark all as read. Please try again.');
    }
  }

  protected onClick(n: Notification): void {
    if (!n.is_read) {
      this.items.update((list) => list.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      this.serverUnread.update((c) => Math.max(0, c - 1));
      this.api
        .markNotificationRead(n.id)
        .then((res) => {
          const count = (res as { unread_count?: number } | null)?.unread_count;
          if (typeof count === 'number') this.serverUnread.set(count);
        })
        .catch(() => void this.fetch()); // the server is the truth: reload instead of guessing
    }
    // Open the detail modal instead of navigating away immediately; the list panel
    // closes so the modal owns focus (and the mobile left-drawer slides away).
    this.open.set(false);
    this.selected.set({ ...n, is_read: true });
  }

  protected closeDetail(): void {
    this.selected.set(null);
  }

  /** OP95: Escape does what tapping the backdrop does (the detail modal first, then the list). */
  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.selected()) this.closeDetail();
    else if (this.open()) this.close();
  }

  /** Detail-modal primary CTA: navigate to the notification's target, then close. */
  protected goToAction(n: Notification): void {
    this.selected.set(null);
    if (n.action_url) {
      const path = n.action_url.replace(/^https?:\/\/[^/]+/, '');
      void this.router.navigateByUrl(path);
    }
  }

  /** Detail-modal CTA label: the API's own label when it sends one (OP115 3a), else from the event type. */
  protected actionLabel(n: Notification): string {
    if (n.action_label?.trim()) return n.action_label.trim();
    switch (n.event_key) {
      case 'certificate_issued':
      case 'certificate_reissued':
        return 'View certificate';
      case 'enrolment_reminder':
        return 'Continue course';
      case 'course_completed':
      case 'quiz_passed':
        return 'View course';
      case 'overdue':
      case 'due_today':
      case 'due_in_2_days':
      case 'due_in_7_days':
        return 'Resume course';
      case 'enrolment_created':
      case 're_enrolled':
        return 'Start course';
      default:
        return 'View details';
    }
  }

  // ---- presentation ---------------------------------------------------------
  protected accent(n: Notification): 'danger' | 'success' | 'brand' | 'muted' {
    switch (n.event_key) {
      case 'overdue':
      case 'due_today':
        return 'danger';
      case 'course_completed':
      case 'quiz_passed':
      case 'certificate_issued':
      case 'certificate_reissued':
        return 'success';
      case 'completion_expired':
        return 'danger';
      case 'enrolment_reminder':
      case 'due_in_2_days':
      case 'due_in_7_days':
      case 'enrolment_created':
      case 're_enrolled':
        return 'brand';
      default:
        return n.priority === 'high' ? 'danger' : 'muted';
    }
  }
  protected glyph(n: Notification): string {
    switch (n.event_key) {
      case 'course_completed': return '🏆';
      case 'quiz_passed': return '✓';
      case 'certificate_issued':
      case 'certificate_reissued': return '🎓';
      case 'enrolment_reminder': return '⏳';
      case 'completion_expired': return '⌛';
      case 'overdue':
      case 'due_today': return '⏰';
      case 'due_in_2_days':
      case 'due_in_7_days': return '📅';
      case 'enrolment_created':
      case 're_enrolled': return '📚';
      default: return '🔔';
    }
  }
}
