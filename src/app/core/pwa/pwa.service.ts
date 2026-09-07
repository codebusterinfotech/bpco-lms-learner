// src/app/core/pwa/pwa.service.ts
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

/** How often a long-lived tab re-checks for a new deploy. */
const UPDATE_POLL_MS = 30 * 60 * 1000;

/** Remembers a dismissed install prompt so it isn't re-offered every load. */
const INSTALL_DISMISSED_KEY = 'elevity:install-dismissed';

/**
 * The `beforeinstallprompt` event — not in lib.dom yet, so typed locally.
 * Chromium-only; Safari/Firefox never fire it (iOS installs via Share → Add to
 * Home Screen), which is why the install banner is opportunistic, not required.
 */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * PWA state for the learner app: new-version availability, connectivity, and
 * the deferred install prompt. Rendered by PwaBannerComponent at the app root.
 *
 * Update policy is deliberately *never* automatic. A learner may be mid-quiz or
 * mid-lesson, and reloading would discard un-submitted answers — so a new
 * version waits behind an explicit "Reload" the learner chooses. The one
 * exception is an unrecoverable service-worker state, where the cached app is
 * already broken and a reload is the only way back.
 */
@Injectable({ providedIn: 'root' })
export class PwaService {
  private readonly swUpdate = inject(SwUpdate);
  private readonly destroyRef = inject(DestroyRef);

  /** A new deploy is downloaded and ready to activate on reload. */
  readonly updateReady = signal(false);

  /** The browser reports no connectivity. */
  readonly offline = signal(!navigator.onLine);

  /** Set when the browser offers an install prompt we can trigger later. */
  readonly canInstall = signal(false);

  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private pollId: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.watchConnectivity();
    this.watchInstallPrompt();
    if (this.swUpdate.isEnabled) this.watchVersions();

    this.destroyRef.onDestroy(() => {
      if (this.pollId !== null) clearInterval(this.pollId);
    });
  }

  /** Activate the waiting version and reload into it. */
  async reloadForUpdate(): Promise<void> {
    try {
      await this.swUpdate.activateUpdate();
    } catch {
      // Activation can fail if the version was cleaned up — a plain reload
      // still lands on the fresh assets, so fall through to it.
    }
    location.reload();
  }

  /** Show the browser's install dialog. No-op where the prompt isn't available. */
  async install(): Promise<void> {
    const prompt = this.deferredPrompt;
    if (!prompt) return;
    // A deferred prompt is single-use; drop it before awaiting the choice.
    this.deferredPrompt = null;
    this.canInstall.set(false);
    await prompt.prompt();
    await prompt.userChoice.catch(() => undefined);
  }

  /** Dismiss the install offer for good on this device. */
  dismissInstall(): void {
    this.deferredPrompt = null;
    this.canInstall.set(false);
    try {
      localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {
      // Private mode / storage disabled — the offer simply returns next load.
    }
  }

  private watchVersions(): void {
    this.swUpdate.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') this.updateReady.set(true);
    });

    // The cached app is broken (e.g. assets evicted mid-version). Nothing the
    // learner can act on, and staying put keeps them on a half-broken app.
    this.swUpdate.unrecoverable.subscribe(() => location.reload());

    // Long-lived tabs (a learner leaves the app open all day) would otherwise
    // only notice a deploy on their next cold start.
    this.pollId = setInterval(() => {
      void this.swUpdate.checkForUpdate().catch(() => undefined);
    }, UPDATE_POLL_MS);
  }

  private watchConnectivity(): void {
    const online = () => this.offline.set(false);
    const offline = () => this.offline.set(true);
    addEventListener('online', online);
    addEventListener('offline', offline);
    this.destroyRef.onDestroy(() => {
      removeEventListener('online', online);
      removeEventListener('offline', offline);
    });
  }

  private watchInstallPrompt(): void {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
    } catch {
      // Storage unavailable — treat as not dismissed.
    }
    if (dismissed) return;

    const handler = (e: Event) => {
      // Suppress Chrome's own mini-infobar so the offer appears in our chrome.
      e.preventDefault();
      this.deferredPrompt = e as BeforeInstallPromptEvent;
      this.canInstall.set(true);
    };
    addEventListener('beforeinstallprompt', handler);

    const installed = () => {
      this.deferredPrompt = null;
      this.canInstall.set(false);
    };
    addEventListener('appinstalled', installed);

    this.destroyRef.onDestroy(() => {
      removeEventListener('beforeinstallprompt', handler);
      removeEventListener('appinstalled', installed);
    });
  }
}
