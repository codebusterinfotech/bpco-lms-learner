// src/app/features/learn/lesson/viewers/video-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import type { PositionSaveBody, ProgressPayload } from '../../models/learner.models';

interface VideoContent {
  bunny_video_id: string;
  playback_url: string;
  duration_seconds: number | null;
  thumbnail_url: string | null;
  min_watch_percent?: number | null;
}

/**
 * Video viewer (L03 / M03). Live videos are Bunny Stream **iframe embeds**
 * (`playback_url`), so we embed the iframe for real playback and track watch
 * progress via the Player.js postMessage protocol Bunny supports (timeupdate →
 * max_seen / duration; ended → 100%). `duration_seconds` is often null on the
 * API, so duration comes from the player. When the embed can't be tracked
 * (no Player.js events — e.g. a non-Bunny sample), the shell is told so that Mark
 * Complete stays reachable, and the server decides: time on this page is saved as
 * watched time, which the server checks against real time. `immersive` = full-bleed mobile.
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
      @if (resumeFrom() !== null) {
        <!-- LF9: a returning learner continues where they stopped, and can start over. -->
        <div class="vid-resume">
          Continuing from {{ clock(resumeFrom()!) }} ·
          <button type="button" (click)="startOver()">Start from beginning</button>
        </div>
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
  /** True when the player sends no progress at all, so the page cannot tell how far it got. */
  readonly untrackable = output<boolean>();

  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');

  protected readonly duration = signal(0);
  protected readonly maxSeen = signal(0);
  /** Where the learner is now (LF9); saved as the resume point. maxSeen stays the furthest point. */
  private readonly current = signal(0);
  /** Saved resume point, or null when the video starts from the beginning (LF9). */
  private savedPosition: number | null = null;
  /** Shown as "Continuing from …" until the learner presses play or starts over. */
  protected readonly resumeFrom = signal<number | null>(null);
  private resumed = false;
  protected readonly trackable = signal(false);

  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private clockTimer: ReturnType<typeof setInterval> | null = null;
  private saveThrottle = 0;
  /** Seconds played since the last save; drags add nothing (SEC64). */
  private played = 0;
  private lastSecs: number | null = null;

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
    let src: string;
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
    // SEC75: only our own player frame may move progress; another page that holds this tab
    // (opened it, or is framed in it) could otherwise send fake "timeupdate" or "ended".
    if (!e.source || e.source !== this.frame()?.nativeElement.contentWindow) return;
    let data: unknown = e.data;
    if (typeof data === 'string') {
      try { data = JSON.parse(data); } catch { return; }
    }
    const msg = data as { context?: string; event?: string; value?: { seconds?: number; duration?: number } };
    if (!msg || msg.context !== 'player.js') return;
    if (msg.event === 'ready') {
      this.markTrackable(); // the player answers, so a learner who has not pressed play yet is not "untrackable"
      this.subscribe();
      this.resume();
    } else if (msg.event === 'play') {
      this.resumeFrom.set(null);
    } else if (msg.event === 'timeupdate' && msg.value) {
      const dur = msg.value.duration ?? this.content().duration_seconds ?? 0;
      const secs = msg.value.seconds ?? 0;
      if (dur > 0) {
        this.markTrackable();
        this.duration.set(dur);
        this.countPlayed(secs);
        this.current.set(secs);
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
        // LF9 (user 2a): a finished video, or one stopped in its last 10 seconds, starts from the beginning.
        const pos = 'position_seconds' in p ? p.position_seconds ?? 0 : 0;
        this.savedPosition = !this.completed() && pos >= 1 && pos < dur - 10 ? pos : null;
        untracked(() => this.current.set(this.savedPosition ?? 0));
        // untracked: emit() reads maxSeen(); tracking it would re-seed on every progress tick.
        untracked(() => this.emit());
      }
    });
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('message', this.onMessage);
      if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
      this.stopFallbackClock();
    });
  }

  protected onFrameLoad(): void {
    this.subscribe();
    // If the player says nothing at all shortly, tell the shell so that Mark Complete
    // isn't a dead-end for un-trackable embeds; the server still makes the decision.
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    this.fallbackTimer = setTimeout(() => {
      if (!this.trackable()) {
        this.untrackable.emit(true);
        this.startFallbackClock();
      }
    }, 6000);
  }

  private markTrackable(): void {
    this.trackable.set(true);
    this.untrackable.emit(false);
    this.stopFallbackClock();
  }

  /**
   * Without player events, time on this page stands in for watching, at the fastest
   * speed the server accepts (2x). It saves regularly, as a tracked player would, so
   * the server's own clock counts it. Nothing on screen depends on this.
   */
  private startFallbackClock(): void {
    if (this.clockTimer) return;
    const length = this.content().duration_seconds ?? Number.MAX_SAFE_INTEGER;
    const startedAt = Date.now();
    const seed = this.maxSeen();
    let lastSave = startedAt;
    const tick = () => {
      const before = this.maxSeen();
      this.maxSeen.set(Math.min(length, seed + ((Date.now() - startedAt) / 1000) * 2));
      this.played += Math.max(0, this.maxSeen() - before);
      if (Date.now() - lastSave >= 15000) { lastSave = Date.now(); this.flush(); }
      if (this.maxSeen() >= length) this.stopFallbackClock();
    };
    tick();
    this.clockTimer = setInterval(tick, 1000);
  }

  private stopFallbackClock(): void {
    if (this.clockTimer) clearInterval(this.clockTimer);
    this.clockTimer = null;
  }

  /**
   * Commands to the player go to any origin ('*'): they carry nothing private (which events to
   * send, where to seek), and the player's own origin can differ from playback_url after redirects.
   * What matters is that replies are only taken from this frame (onMessage, SEC75).
   */
  private subscribe(): void {
    const win = this.frame().nativeElement.contentWindow;
    if (!win) return;
    for (const ev of ['ready', 'timeupdate', 'ended', 'play']) {
      win.postMessage(
        JSON.stringify({ context: 'player.js', version: '0.0.1', method: 'addEventListener', value: ev, listener: 'l_' + ev }),
        '*',
      );
    }
  }

  /** LF9: on the player's first "ready", jump to the saved point and show the note. */
  private resume(): void {
    if (this.resumed || this.savedPosition == null) return;
    this.resumed = true;
    this.seek(this.savedPosition);
    this.resumeFrom.set(this.savedPosition);
  }

  protected startOver(): void {
    this.seek(0);
    this.current.set(0);
    this.resumeFrom.set(null);
  }

  private seek(seconds: number): void {
    this.frame().nativeElement.contentWindow?.postMessage(
      JSON.stringify({ context: 'player.js', version: '0.0.1', method: 'setCurrentTime', value: seconds }),
      '*',
    );
  }

  protected clock(secs: number): string {
    const s = Math.floor(secs);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    const mm = h ? String(m).padStart(2, '0') : String(m);
    return (h ? `${h}:` : '') + `${mm}:${String(r).padStart(2, '0')}`;
  }

  /** Saves the latest position now, so Mark Complete does not wait for the next regular save. */
  flushPosition(): void { this.flush(); }

  private emit(): void {
    if (this.duration() > 0) this.engagementChange.emit((this.maxSeen() / this.duration()) * 100);
  }
  /** Small forward steps are playing; a bigger jump is a drag and adds nothing. */
  private countPlayed(secs: number): void {
    const last = this.lastSecs;
    this.lastSecs = secs;
    if (last == null) return;
    const step = secs - last;
    if (step > 0 && step <= 3) this.played += step;
  }

  private flush(): void {
    const played = Math.round(this.played * 10) / 10;
    this.played = 0;
    this.positionSave.emit({
      position_seconds: Math.round(this.trackable() && this.lastSecs != null ? this.current() : this.maxSeen()),
      max_seen_seconds: Math.round(this.maxSeen()),
      played_seconds: played,
      time_spent_delta_seconds: 5,
    });
  }
}
