// src/app/core/pwa/pwa-banner.component.ts
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PwaService } from './pwa.service';
import { displayName } from '../brand/brand';

/**
 * App-root banner for the three PWA states, in priority order:
 *   offline  →  update ready  →  installable
 *
 * Only one shows at a time. Offline outranks the rest because it explains why
 * the screen behind it is failing to load; the install offer is the least
 * urgent and is suppressed while either of the others is up.
 *
 * It sits below the toast layer so transient messages still stack on top, and
 * is pinned to the bottom on mobile to stay clear of the app shell's top bar.
 */
@Component({
  selector: 'app-pwa-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (pwa.offline()) {
      <div class="pwa-banner pwa-banner--offline" role="status">
        <span class="pwa-banner__dot" aria-hidden="true"></span>
        <span class="pwa-banner__text">
          You're offline. Pages you've already opened still work — new content
          will load when you're back.
        </span>
      </div>
    } @else if (pwa.updateReady()) {
      <div class="pwa-banner" role="status">
        <span class="pwa-banner__text">A new version of {{ appName }} is ready.</span>
        <button type="button" class="pwa-banner__action" (click)="pwa.reloadForUpdate()">
          Reload
        </button>
      </div>
    } @else if (pwa.canInstall()) {
      <div class="pwa-banner" role="status">
        <span class="pwa-banner__text">Install {{ appName }} for quicker access.</span>
        <button type="button" class="pwa-banner__action" (click)="pwa.install()">Install</button>
        <button
          type="button"
          class="pwa-banner__dismiss"
          aria-label="Dismiss install prompt"
          (click)="pwa.dismissInstall()"
        >
          &times;
        </button>
      </div>
    }
  `,
  styles: `
    .pwa-banner {
      position: fixed;
      left: 50%;
      bottom: calc(var(--space-4) + env(safe-area-inset-bottom, 0px));
      transform: translateX(-50%);
      z-index: calc(var(--z-toast) - 1);

      display: flex;
      align-items: center;
      gap: var(--space-3);
      width: max-content;
      max-width: min(32rem, calc(100vw - var(--space-8)));
      padding: var(--space-3) var(--space-4);

      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-full);
      box-shadow: var(--shadow-lg);

      font-size: var(--text-sm);
      color: var(--color-text);
    }

    /* Offline copy runs longer than one line — square off the pill so it wraps
       without the rounded ends cropping the text. */
    .pwa-banner--offline {
      border-radius: var(--radius-lg);
      color: var(--color-text-muted);
    }

    .pwa-banner__text {
      min-width: 0;
    }

    .pwa-banner__dot {
      flex: none;
      width: 8px;
      height: 8px;
      border-radius: var(--radius-full);
      background: var(--color-warning);
    }

    .pwa-banner__action {
      flex: none;
      padding: var(--space-2) var(--space-4);
      border: 0;
      border-radius: var(--radius-full);
      background: var(--color-tenant-brand);
      color: var(--color-text-inverse);
      font-size: var(--text-sm);
      font-weight: var(--weight-semibold);
      cursor: pointer;
      transition: background var(--transition-base);
    }

    .pwa-banner__action:hover {
      background: var(--color-tenant-brand-hover);
    }

    .pwa-banner__dismiss {
      flex: none;
      padding: 0 var(--space-1);
      border: 0;
      background: none;
      color: var(--color-text-light);
      font-size: 1.125rem;
      line-height: 1;
      cursor: pointer;
    }

    .pwa-banner__dismiss:hover {
      color: var(--color-text-muted);
    }

    @media (prefers-reduced-motion: no-preference) {
      .pwa-banner {
        animation: pwa-banner-in var(--transition-slow);
      }
    }

    @keyframes pwa-banner-in {
      from {
        opacity: 0;
        transform: translate(-50%, var(--space-3));
      }
      to {
        opacity: 1;
        transform: translate(-50%, 0);
      }
    }
  `,
})
export class PwaBannerComponent {
  protected readonly pwa = inject(PwaService);
  /** SW4: the app's name in the banner texts, the client's when one is set. */
  protected readonly appName = displayName();
}
