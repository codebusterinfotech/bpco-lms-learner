// src/app/features/learn/lesson/viewers/youtube-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { PositionSaveBody, ProgressPayload } from '../../models/learner.models';

interface YoutubeContent { video_id: string }

// Minimal YouTube IFrame Player API surface we depend on.
interface YTPlayer {
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}
interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      host?: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, unknown>;
      events?: { onReady?: () => void; onStateChange?: (e: { data: number }) => void };
    },
  ) => YTPlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
}
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** Load the IFrame API script at most once per page; resolves with window.YT.
 *  Rejects after `timeoutMs` so a CSP/network block degrades gracefully. */
let ytApiPromise: Promise<YTNamespace> | null = null;
function loadYouTubeApi(timeoutMs = 6000): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return (ytApiPromise ??= new Promise<YTNamespace>((resolve, reject) => {
    const to = setTimeout(() => reject(new Error('yt-api-timeout')), timeoutMs);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      clearTimeout(to);
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error('yt-api-missing'));
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => { clearTimeout(to); reject(new Error('yt-api-load-error')); };
      document.head.appendChild(s);
    }
  }).catch((e) => { ytApiPromise = null; throw e; }));
}

/**
 * YouTube viewer (L08). Embeds the video via the IFrame Player API and tracks
 * REAL watch engagement: it polls getCurrentTime()/getDuration() every 2s while
 * the video is actually PLAYING (M4LR-194) and stops advancing when paused
 * (M4LR-195), so max_percent reflects genuine watch progress — a learner can no
 * longer unlock Mark Complete without watching. If the API script can't load (CSP /
 * adblock / slow), it still tracks real progress via the embed's postMessage events
 * (also pause-aware), and only if THAT is blocked too does it fall back to a slow
 * conservative timer so completion is never hard-blocked. The poster/thumbnail shows
 * until the learner starts.
 */
@Component({
  selector: 'app-youtube-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="yt" [class.yt--immersive]="immersive()">
      @if (started()) {
        <div class="yt-frame" #mount></div>
      } @else {
        <button type="button" class="yt-poster" (click)="start()" [style.background-image]="posterUrl()">
          <span class="yt-play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4 20 12 7 20 7 4" /></svg></span>
          <span class="yt-badge">YouTube</span>
        </button>
      }
      <div class="yt-track"><span [style.width.%]="maxPercent()"></span></div>
    </div>
  `,
  styles: [
    `
      :host { display: block; }
      .yt-frame, .yt-poster { display: block; width: 100%; aspect-ratio: 16 / 9; border: none; border-radius: 14px 14px 0 0; overflow: hidden; }
      .yt-poster { position: relative; background: #0b1220 center / cover no-repeat; cursor: pointer; }
      .yt-play { position: absolute; inset: 0; margin: auto; width: 68px; height: 48px; border-radius: 12px; background: #f00; display: grid; place-items: center; svg { width: 26px; height: 26px; color: #fff; margin-left: 2px; } }
      .yt-badge { position: absolute; top: 12px; left: 12px; font-size: 0.66rem; font-weight: 800; text-transform: uppercase; color: #fff; background: rgba(0,0,0,0.6); padding: 4px 8px; border-radius: 5px; }
      .yt-track { height: 6px; background: var(--surface-alt, #f1f5f9); border-radius: 0 0 14px 14px; overflow: hidden; span { display: block; height: 100%; background: var(--brand, #ea580c); } }
      .yt--immersive { height: 100%; display: flex; flex-direction: column; }
      .yt--immersive .yt-frame, .yt--immersive .yt-poster { flex: 1; aspect-ratio: auto; border-radius: 0; }
    `,
  ],
})
export class YoutubeViewerComponent {
  readonly content = input.required<YoutubeContent>();
  readonly progress = input<ProgressPayload | null>(null);
  readonly immersive = input(false);
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();

  private readonly destroyRef = inject(DestroyRef);
  protected readonly started = signal(false);
  protected readonly maxPercent = signal(0);
  private readonly mount = viewChild<ElementRef<HTMLElement>>('mount');

  private player: YTPlayer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastSaved = 0;

  // Fallback (no iframe_api script) watch-tracking via the embed's postMessage events.
  private msgListener: ((e: MessageEvent) => void) | null = null;
  private handshakeTimer: ReturnType<typeof setInterval> | null = null;
  private fallbackKickTimer: ReturnType<typeof setTimeout> | null = null;
  private gotFallbackMsg = false;

  protected readonly posterUrl = computed(() => `url(https://i.ytimg.com/vi/${this.content().video_id}/hqdefault.jpg)`);

  constructor() {
    // Restore max_percent from saved progress. untracked emit(): it reads
    // maxPercent(); tracking it would let the watch poller re-trigger this effect.
    effect(() => {
      const p = this.progress();
      if (p && 'max_percent' in p) {
        this.maxPercent.set(Math.round(p.max_percent));
        this.lastSaved = this.maxPercent();
        untracked(() => this.emit());
      }
    });
    // Once the mount div exists (after start()), build the player exactly once.
    effect(() => {
      const el = this.mount()?.nativeElement;
      if (el && !this.player) untracked(() => void this.createPlayer(el));
    });
    this.destroyRef.onDestroy(() => this.teardown());
  }

  protected start(): void {
    this.started.set(true);
  }

  private async createPlayer(container: HTMLElement): Promise<void> {
    // YT replaces the element passed to it with an <iframe>. Give it a throwaway
    // inner node so it never removes the Angular-managed container itself.
    const inner = document.createElement('div');
    container.appendChild(inner);
    try {
      const YT = await loadYouTubeApi();
      if (this.player) return;
      this.player = new YT.Player(inner, {
        videoId: this.content().video_id,
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        // rel:0 = keep end/pause suggestions to THIS channel only (YouTube removed
        // full "no related videos" in 2018 — this is the most restrictive still allowed);
        // iv_load_policy:3 hides annotation cards; modestbranding trims chrome.
        playerVars: { autoplay: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, playsinline: 1, origin: window.location.origin },
        events: {
          onStateChange: (e) => {
            if (e.data === YT.PlayerState.PLAYING) this.startPolling();
            else this.stopPolling();
          },
        },
      });
    } catch {
      // API script blocked (CSP/adblock) or slow (>6s timeout). Embed a plain iframe
      // with enablejsapi=1 and track REAL watch progress from its postMessage
      // infoDelivery events (currentTime/duration) — this is pause-aware because a
      // paused video's currentTime is frozen and bump() is monotonic (fixes the
      // blind-timer bug where progress advanced even while paused). Only if NO message
      // ever arrives (postMessage also blocked) do we start a slow blind timer, so the
      // learner is never hard-blocked from completing.
      inner.remove();
      const frame = document.createElement('iframe');
      frame.id = `yt-fb-${this.content().video_id}`;
      frame.src =
        `https://www.youtube-nocookie.com/embed/${this.content().video_id}` +
        `?autoplay=1&rel=0&modestbranding=1&iv_load_policy=3&playsinline=1&enablejsapi=1` +
        `&origin=${encodeURIComponent(window.location.origin)}`;
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      frame.setAttribute('allowfullscreen', '');
      frame.style.cssText = 'width:100%;height:100%;display:block;border:none;';
      container.appendChild(frame);
      this.trackFallback(frame);
    }
  }

  /** Fallback watch-tracking without the iframe_api script: register for the embed's
   *  postMessage events and drive max_percent from the real currentTime it reports.
   *  Pause-aware for free — a paused video's currentTime is frozen so the monotonic
   *  bump() no-ops. Blind timer only as a last resort if postMessage is also blocked. */
  private trackFallback(frame: HTMLIFrameElement): void {
    const origin = 'https://www.youtube-nocookie.com';
    const listen = () =>
      frame.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: frame.id, channel: 'widget' }), origin);

    this.msgListener = (e: MessageEvent) => {
      if (e.source !== frame.contentWindow) return;
      let d: { event?: string; info?: { currentTime?: number; duration?: number } };
      try { d = JSON.parse(e.data); } catch { return; }
      const info = d?.event === 'infoDelivery' ? d.info : undefined;
      if (!info || typeof info.currentTime !== 'number' || !info.duration || info.duration <= 0) return;
      this.gotFallbackMsg = true;
      this.stopPolling(); // a blind timer must never run alongside real tracking
      this.bump(Math.min(100, Math.round((info.currentTime / info.duration) * 100)));
    };
    window.addEventListener('message', this.msgListener);

    // The embed streams infoDelivery only after a "listening" handshake; the frame
    // may not be ready on the first tick, so retry briefly until a message lands.
    frame.addEventListener('load', listen);
    let tries = 0;
    this.handshakeTimer = setInterval(() => {
      listen();
      if (++tries >= 10 || this.gotFallbackMsg) { clearInterval(this.handshakeTimer!); this.handshakeTimer = null; }
    }, 400);

    // Last resort: postMessage also blocked → advance slowly so completion isn't hard-blocked.
    this.fallbackKickTimer = setTimeout(() => { if (!this.gotFallbackMsg) this.startFallback(); }, 4500);
  }

  private startPolling(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 2000); // poll every 2s while PLAYING
    this.tick();
  }
  private stopPolling(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  /** Real watch progress: max_percent = max(current/duration). Monotonic. */
  private tick(): void {
    const p = this.player;
    if (!p) return;
    const dur = p.getDuration();
    if (!dur || dur <= 0) return; // metadata not ready yet
    const pct = Math.min(100, Math.round((p.getCurrentTime() / dur) * 100));
    this.bump(pct);
    if (pct >= 100) this.stopPolling();
  }

  private startFallback(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      const n = Math.min(100, this.maxPercent() + 2);
      this.bump(n);
      if (n >= 100) this.stopPolling();
    }, 2400);
  }

  /** Saves the latest percent now: normal saves wait for a 3% step, Mark Complete must not. */
  flushPosition(): void {
    this.lastSaved = this.maxPercent();
    this.positionSave.emit({ max_percent: this.maxPercent(), time_spent_delta_seconds: 2 });
  }

  private bump(pct: number): void {
    if (pct <= this.maxPercent()) return; // monotonic
    this.maxPercent.set(pct);
    this.emit();
    if (pct - this.lastSaved >= 3 || pct >= 100) {
      this.lastSaved = pct;
      this.positionSave.emit({ max_percent: pct, time_spent_delta_seconds: 2 });
    }
  }

  private teardown(): void {
    this.stopPolling();
    if (this.msgListener) { window.removeEventListener('message', this.msgListener); this.msgListener = null; }
    if (this.handshakeTimer) { clearInterval(this.handshakeTimer); this.handshakeTimer = null; }
    if (this.fallbackKickTimer) { clearTimeout(this.fallbackKickTimer); this.fallbackKickTimer = null; }
    try { this.player?.destroy(); } catch { /* ignore */ }
    this.player = null;
  }
  private emit(): void { this.engagementChange.emit(this.maxPercent()); }
}
