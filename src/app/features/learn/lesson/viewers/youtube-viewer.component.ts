// src/app/features/learn/lesson/viewers/youtube-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { PositionSaveBody, PositionSaveReply, ProgressPayload } from '../../models/learner.models';
import { PLAYER_SILENT_MS } from './video-viewer.component';

/** OP182: duration_seconds is the length the admin's editor read from YouTube (null: not known). */
interface YoutubeContent { video_id: string; duration_seconds?: number | null; min_watch_percent?: number | null }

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

/** OP182: the most real time that may lie between two readings of the player's time. */
const MAX_READ_GAP_S = 3;

/**
 * YouTube viewer (L08). Embeds the video with YouTube's IFrame Player API and counts, like the video
 * viewer, only the seconds really played (OP182, DEC-222 answer 2a): it reads the player's time every
 * 2 s while PLAYING; a forward step no bigger than real time at 2x is playing, a bigger jump (a drag
 * or a seek) adds nothing. Saves send the seconds played; the server counts them against the length
 * the admin's editor read and answers with its count, which the bar follows (serverCount). If the
 * API script is blocked it tracks the embed's postMessage events the same way. If neither answers
 * within PLAYER_SILENT_MS of pressing play, the learner sees a message with Try again and nothing
 * counts (OP181: the old blind timer reached 90% in about 2 minutes whatever the length).
 */
@Component({
  selector: 'app-youtube-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="yt" [class.yt--immersive]="immersive()">
      @if (started()) {
        <div class="yt-stage">
          <div class="yt-frame" #mount></div>
          @if (cantTrack()) {
            <!-- OP181: no tracking answered; nothing counts until it does. -->
            <div class="yt-cant" role="alert">
              <p>We can't track your watching on this video. Turn off any ad or tracking blocker for this site, then press Try again.</p>
              <button type="button" (click)="tryAgain()">Try again</button>
            </div>
          }
        </div>
      } @else {
        <button type="button" class="yt-poster" (click)="start()" [style.background-image]="posterUrl()">
          <span class="yt-play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4 20 12 7 20 7 4" /></svg></span>
          <span class="yt-badge">YouTube</span>
        </button>
      }
      <div class="yt-track"><span [style.width.%]="percent()"></span></div>
    </div>
  `,
  styles: [
    `
      :host { display: block; }
      .yt-stage { position: relative; }
      .yt-frame, .yt-poster { display: block; width: 100%; aspect-ratio: 16 / 9; border: none; border-radius: 14px 14px 0 0; overflow: hidden; }
      .yt-poster { position: relative; background: #0b1220 center / cover no-repeat; cursor: pointer; }
      .yt-play { position: absolute; inset: 0; margin: auto; width: 68px; height: 48px; border-radius: 12px; background: #f00; display: grid; place-items: center; svg { width: 26px; height: 26px; color: #fff; margin-left: 2px; } }
      .yt-badge { position: absolute; top: 12px; left: 12px; font-size: 0.66rem; font-weight: 800; text-transform: uppercase; color: #fff; background: rgba(0,0,0,0.6); padding: 4px 8px; border-radius: 5px; }
      .yt-track { height: 6px; background: var(--surface-alt, #f1f5f9); border-radius: 0 0 14px 14px; overflow: hidden; span { display: block; height: 100%; background: var(--brand, #ea580c); } }
      .yt-cant { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.875rem; padding: 1.25rem; text-align: center; background: rgba(11, 18, 32, 0.92); color: #fff; border-radius: 14px 14px 0 0; }
      .yt-cant p { margin: 0; max-width: 26rem; font-size: 0.9375rem; font-weight: 600; line-height: 1.45; }
      .yt-cant button { border: none; border-radius: 8px; padding: 0.625rem 1.25rem; background: #fff; color: #0b1220; font-size: 0.875rem; font-weight: 700; cursor: pointer; min-height: 44px; }
      .yt-cant button:hover { background: #e2e8f0; }
      .yt-cant button:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
      .yt--immersive { height: 100%; display: flex; flex-direction: column; }
      .yt--immersive .yt-stage { flex: 1; display: flex; flex-direction: column; }
      .yt--immersive .yt-frame, .yt--immersive .yt-poster { flex: 1; aspect-ratio: auto; border-radius: 0; }
      .yt--immersive .yt-cant { border-radius: 0; }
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
  /** OP181: no tracking answered within PLAYER_SILENT_MS of pressing play. */
  protected readonly cantTrack = signal(false);
  private readonly mount = viewChild<ElementRef<HTMLElement>>('mount');

  /** Length in seconds: the admin's (what the server counts against), else the player's. */
  private readonly duration = signal(0);
  /** Furthest point reached, and the seconds the server will count (grows only by playing). */
  private readonly maxSeen = signal(0);
  private readonly counted = signal(0);
  protected readonly percent = computed(() => (this.duration() > 0 ? Math.min(100, (this.counted() / this.duration()) * 100) : 0));
  /** What `counted` was when each save was sent, to compare with the server's reply. */
  private readonly sentCounted = new WeakMap<object, number>();

  private player: YTPlayer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private silentTimer: ReturnType<typeof setTimeout> | null = null;
  /** Seconds played since the last save, and the last time reading (player seconds, wall clock ms). */
  private played = 0;
  private current = 0;
  private lastSecs: number | null = null;
  private lastAt = 0;
  private saveThrottle = 0;

  // postMessage tracking when the iframe_api script is blocked.
  private msgListener: ((e: MessageEvent) => void) | null = null;
  private handshakeTimer: ReturnType<typeof setInterval> | null = null;

  protected readonly posterUrl = computed(() => `url(https://i.ytimg.com/vi/${this.content().video_id}/hqdefault.jpg)`);

  constructor() {
    // Seed from saved progress: the seconds the server counted (OP182). untracked emit().
    effect(() => {
      const p = this.progress();
      const length = this.content().duration_seconds ?? 0;
      if (length > 0) untracked(() => this.duration.set(length));
      if (p && 'max_percent' in p) {
        // The YouTube progress also carries max_seen_seconds; kept out of the shared type, where
        // "max_seen_seconds in p" tells video and audio progress apart.
        const seen = (p as { max_seen_seconds?: number }).max_seen_seconds ?? 0;
        untracked(() => {
          this.maxSeen.set(seen);
          this.counted.set(seen);
          this.emit();
        });
      }
    });
    // Once the mount div exists (after start()), build the player exactly once.
    effect(() => {
      const el = this.mount()?.nativeElement;
      if (el && !this.player && !this.msgListener) untracked(() => void this.createPlayer(el));
    });
    this.destroyRef.onDestroy(() => this.teardown());
  }

  protected start(): void {
    this.started.set(true);
    this.startSilentTimer();
  }

  /** OP181: rebuild the player from scratch (the API script is tried again too). */
  protected tryAgain(): void {
    this.teardown();
    this.cantTrack.set(false);
    const el = this.mount()?.nativeElement;
    if (el) {
      el.replaceChildren();
      void this.createPlayer(el);
    }
    this.startSilentTimer();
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
          onReady: () => this.tracking(),
          onStateChange: (e) => {
            this.tracking();
            if (e.data === YT.PlayerState.PLAYING) this.startPolling();
            else {
              if (e.data === YT.PlayerState.ENDED) this.read(this.duration() || (this.player?.getDuration() ?? 0), this.player?.getDuration() ?? 0);
              else this.tick(); // the seconds played up to the pause
              this.stopPolling();
              // Paused or buffering (a jump buffers): count afresh when playing goes on, so the time
              // spent stopped never makes a jump look like playing.
              this.lastSecs = null;
              this.flush();
            }
          },
        },
      });
    } catch {
      // API script blocked (CSP/adblock) or slow (>6s timeout). Embed a plain iframe
      // with enablejsapi=1 and track the time from its postMessage infoDelivery events,
      // counted the same way (a jump adds nothing).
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

  /** Tracking without the iframe_api script: the embed's postMessage events, after a "listening" handshake. */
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
      this.tracking();
      this.read(info.currentTime, info.duration);
    };
    window.addEventListener('message', this.msgListener);

    frame.addEventListener('load', listen);
    let tries = 0;
    this.handshakeTimer = setInterval(() => {
      listen();
      if (++tries >= 10 && this.handshakeTimer) { clearInterval(this.handshakeTimer); this.handshakeTimer = null; }
    }, 400);
  }

  /** Something answered: tracking works, so no message (it hides by itself if it was showing). */
  private tracking(): void {
    this.stopSilentTimer();
    this.cantTrack.set(false);
  }
  private startSilentTimer(): void {
    this.stopSilentTimer();
    this.silentTimer = setTimeout(() => {
      this.silentTimer = null;
      this.cantTrack.set(true);
    }, PLAYER_SILENT_MS);
  }
  private stopSilentTimer(): void {
    if (this.silentTimer) clearTimeout(this.silentTimer);
    this.silentTimer = null;
  }

  private startPolling(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 2000); // read every 2s while PLAYING
    this.tick();
  }
  private stopPolling(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  private tick(): void {
    const p = this.player;
    if (p) this.read(p.getCurrentTime(), p.getDuration());
  }

  /**
   * One reading of the player's time. A forward step no bigger than the real time since the last
   * reading at 2x (plus a second of slack) is playing and counts; a bigger jump or a step back adds
   * nothing (OP182, as SEC64 for video).
   */
  private read(secs: number, playerDuration: number): void {
    if (!this.duration() && playerDuration > 0) this.duration.set(playerDuration);
    const length = this.duration();
    if (!(length > 0)) return; // metadata not ready yet
    const now = Date.now();
    if (this.lastSecs != null) {
      const step = secs - this.lastSecs;
      // At most MAX_READ_GAP_S of real time between two readings counts (readings come every 2 s
      // while playing); a longer gap means the player was stopped, and a jump then adds nothing.
      const realSeconds = Math.min((now - this.lastAt) / 1000, MAX_READ_GAP_S);
      if (step > 0 && step <= realSeconds * 2 + 1) {
        this.played += step;
        this.counted.set(Math.min(length, this.counted() + step));
      }
    }
    this.lastSecs = secs;
    this.lastAt = now;
    this.current = secs;
    if (secs > this.maxSeen()) this.maxSeen.set(Math.min(length, secs));
    this.emit();
    if (now - this.saveThrottle > 5000) { this.saveThrottle = now; this.flush(); }
  }

  /** Saves the latest count now, so Mark Complete does not wait for the next regular save. */
  flushPosition(): void { this.flush(); }

  /**
   * OP200, OP182: the server's reply to one of this viewer's saves. When it counted clearly less than
   * was sent (the 2x limit, a lost save), the percent goes down to it. Returns the new percent, or null.
   */
  serverCount(reply: PositionSaveReply | null, sent: PositionSaveBody): number | null {
    const before = this.sentCounted.get(sent);
    const server = reply?.counted_seconds;
    if (before == null || server == null || this.duration() <= 0) return null;
    const short = before - server;
    if (short <= 1) return null; // rounding on the server
    this.counted.set(Math.max(0, this.counted() - short));
    return this.percent();
  }

  private flush(): void {
    const played = Math.round(this.played * 10) / 10;
    this.played = 0;
    const body = {
      position_seconds: Math.round(this.current),
      max_seen_seconds: Math.round(this.maxSeen()),
      played_seconds: played,
      time_spent_delta_seconds: 5,
    };
    this.sentCounted.set(body, this.counted());
    this.positionSave.emit(body);
  }

  private teardown(): void {
    this.stopPolling();
    this.stopSilentTimer();
    if (this.msgListener) { window.removeEventListener('message', this.msgListener); this.msgListener = null; }
    if (this.handshakeTimer) { clearInterval(this.handshakeTimer); this.handshakeTimer = null; }
    try { this.player?.destroy(); } catch { /* ignore */ }
    this.player = null;
    this.lastSecs = null;
  }
  private emit(): void {
    if (this.duration() > 0) this.engagementChange.emit(this.percent());
  }
}
