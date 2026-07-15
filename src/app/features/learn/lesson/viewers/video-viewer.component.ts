// src/app/features/learn/lesson/viewers/video-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import type { PositionSaveBody, ProgressPayload } from '../../models/learner.models';

interface VideoContent {
  bunny_video_id: string;
  playback_url: string;
  duration_seconds: number | null;
  thumbnail_url: string | null;
}

/**
 * Video viewer (L03 / M03). Live videos are Bunny Stream **iframe embeds**
 * (`playback_url`), so we embed the iframe for real playback and track watch
 * progress via the Player.js postMessage protocol Bunny supports (timeupdate →
 * max_seen / duration; ended → 100%). `duration_seconds` is often null on the
 * API, so duration comes from the player. When the embed can't be tracked
 * (no Player.js events — e.g. a non-Bunny sample), a "mark as watched" fallback
 * appears so the engagement gate stays reachable. `immersive` = full-bleed mobile.
 */
@Component({
  selector: 'app-video-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vid" [class.vid--immersive]="immersive()">
      <div class="frame">
        <iframe
          #frame
          class="vid-iframe"
          [src]="safeUrl()"
          title="Video lesson"
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowfullscreen
          (load)="onFrameLoad()"
        ></iframe>
      </div>

      @if (showFallback() && !completed()) {
        <label class="vid-fallback">
          <input type="checkbox" [checked]="confirmed()" (change)="onConfirm($event)" />
          <span>I've watched this video</span>
        </label>
      }
    </div>
  `,
  styleUrl: './video-viewer.component.scss',
})
export class VideoViewerComponent {
  readonly content = input.required<VideoContent>();
  readonly progress = input<ProgressPayload | null>(null);
  readonly completed = input(false);
  readonly immersive = input(false);
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();

  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');

  protected readonly duration = signal(0);
  protected readonly maxSeen = signal(0);
  protected readonly trackable = signal(false);
  protected readonly showFallback = signal(false);
  protected readonly confirmed = signal(false);

  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private saveThrottle = 0;

  /**
   * Bunny's embed player autoplays unless the URL says otherwise, and this iframe
   * mounts as soon as the lesson opens — so the learner must press play themselves.
   * The param is appended here rather than signed into `playback_url` upstream:
   * Bunny's token covers videoId + expires only, so extra query params are safe.
   */
  protected readonly safeUrl = computed<SafeResourceUrl>(() => {
    const raw = this.content().playback_url ?? '';
    // An empty url would resolve to this app's own origin and frame the learner
    // inside itself; blank it instead.
    if (!raw.trim()) return this.sanitizer.bypassSecurityTrustResourceUrl('about:blank');
    let src = raw;
    try {
      const u = new URL(raw, window.location.origin);
      u.searchParams.set('autoplay', 'false');
      src = u.toString();
    } catch {
      src = raw + (raw.includes('?') ? '&' : '?') + 'autoplay=false';
    }
    return this.sanitizer.bypassSecurityTrustResourceUrl(src);
  });

  private readonly onMessage = (e: MessageEvent) => {
    let data: unknown = e.data;
    if (typeof data === 'string') {
      try { data = JSON.parse(data); } catch { return; }
    }
    const msg = data as { context?: string; event?: string; value?: { seconds?: number; duration?: number } };
    if (!msg || msg.context !== 'player.js') return;
    if (msg.event === 'ready') {
      this.subscribe();
    } else if (msg.event === 'timeupdate' && msg.value) {
      const dur = msg.value.duration ?? this.content().duration_seconds ?? 0;
      const secs = msg.value.seconds ?? 0;
      if (dur > 0) {
        this.trackable.set(true);
        this.showFallback.set(false);
        this.duration.set(dur);
        if (secs > this.maxSeen()) this.maxSeen.set(secs);
        this.emit();
        if (Date.now() - this.saveThrottle > 5000) { this.saveThrottle = Date.now(); this.flush(); }
      }
    } else if (msg.event === 'ended') {
      if (this.duration() > 0) this.maxSeen.set(this.duration());
      this.emit();
      this.flush();
    }
  };

  constructor() {
    window.addEventListener('message', this.onMessage);
    // Seed from saved progress (video progress: position/max_seen seconds).
    effect(() => {
      const p = this.progress();
      const dur = this.content().duration_seconds;
      if (p && 'max_seen_seconds' in p && dur) {
        this.duration.set(dur);
        this.maxSeen.set(p.max_seen_seconds ?? 0);
        // untracked: emit() reads maxSeen(); tracking it would re-seed on every progress tick.
        untracked(() => this.emit());
      }
    });
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('message', this.onMessage);
      if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    });
  }

  protected onFrameLoad(): void {
    this.subscribe();
    // If no Player.js progress arrives shortly, reveal the manual fallback so the
    // engagement gate isn't a dead-end for un-trackable embeds.
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    this.fallbackTimer = setTimeout(() => {
      if (!this.trackable()) this.showFallback.set(true);
    }, 6000);
  }

  private subscribe(): void {
    const win = this.frame().nativeElement.contentWindow;
    if (!win) return;
    for (const ev of ['ready', 'timeupdate', 'ended']) {
      win.postMessage(
        JSON.stringify({ context: 'player.js', version: '0.0.1', method: 'addEventListener', value: ev, listener: 'l_' + ev }),
        '*',
      );
    }
  }

  protected onConfirm(e: Event): void {
    const on = (e.target as HTMLInputElement).checked;
    this.confirmed.set(on);
    this.engagementChange.emit(on ? 100 : 0);
    if (on) this.flush();
  }

  private emit(): void {
    if (this.duration() > 0) this.engagementChange.emit((this.maxSeen() / this.duration()) * 100);
  }
  private flush(): void {
    this.positionSave.emit({
      position_seconds: Math.round(this.maxSeen()),
      max_seen_seconds: Math.round(this.maxSeen()),
      time_spent_delta_seconds: 5,
    });
  }
}
