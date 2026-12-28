// src/app/features/learn/lesson/viewers/video-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import type { PositionSaveBody, PositionSaveReply, ProgressPayload } from '../../models/learner.models';

interface VideoContent {
  bunny_video_id: string;
  playback_url: string;
  duration_seconds: number | null;
  thumbnail_url: string | null;
  min_watch_percent?: number | null;
}

interface PlayerEvent { event?: string; value?: { seconds?: number; duration?: number } }

/** OP199 (user 2026-12-04): how long the player may stay silent before the learner is told. */
export const PLAYER_SILENT_MS = 10_000;

/**
 * Video viewer (L03 / M03). Live videos are Bunny Stream **iframe embeds**
 * (`playback_url`), so we embed the iframe for real playback and track watch
 * progress via the Player.js postMessage protocol Bunny supports (timeupdate,
 * ended). `duration_seconds` is often null on the API, so duration comes from the
 * player. OP200: the percent shown is what the server counts: only seconds really
 * played (a drag adds nothing), corrected by each save's reply (serverCount).
 * OP199: a player that says nothing is not watching: after PLAYER_SILENT_MS the
 * learner sees a message with Try again, and nothing counts. `immersive` = full-bleed mobile.
 * SW47: without Bunny the API gives the uploaded file itself (`/uploads/...`). A bare file in a
 * frame tells nothing, so it plays in a <video> element, whose events go the same way.
 */
@Component({
  selector: 'app-video-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vid" [class.vid--immersive]="immersive()">
      <div class="frame">
        @if (fileUrl(); as src) {
          <!-- SW47: a file of the LMS itself: the browser's own player. -->
          <video
            #file
            class="vid-iframe"
            [src]="src"
            aria-label="Video lesson"
            controls
            playsinline
            preload="metadata"
            (loadedmetadata)="onFile('ready')"
            (play)="onFile('play')"
            (timeupdate)="onFile('timeupdate')"
            (ended)="onFile('ended')"
            (error)="onFileError()"
          ></video>
        } @else {
          <iframe
            #frame
            class="vid-iframe"
            [src]="safeUrl()"
            title="Video lesson"
            allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowfullscreen
            (load)="onFrameLoad()"
          ></iframe>
        }
        @if (cantPlay()) {
          <!-- OP199: the player said nothing; no time counts until it plays. -->
          <div class="vid-cant" role="alert">
            <p>This video can't play right now. Check your connection and press Try again.</p>
            <button type="button" (click)="tryAgain()">Try again</button>
          </div>
        }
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

  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');
  private readonly file = viewChild<ElementRef<HTMLVideoElement>>('file');

  protected readonly duration = signal(0);
  protected readonly maxSeen = signal(0);
  /** OP200: seconds the server will count: grows only by seconds really played, never past maxSeen. */
  private readonly counted = signal(0);
  /** What `counted` was when each save was sent, to compare with the server's reply. */
  private readonly sentCounted = new WeakMap<object, number>();
  /** Where the learner is now (LF9); saved as the resume point. maxSeen stays the furthest point. */
  private readonly current = signal(0);
  /** Saved resume point, or null when the video starts from the beginning (LF9). */
  private savedPosition: number | null = null;
  /** Shown as "Continuing from …" until the learner presses play or starts over. */
  protected readonly resumeFrom = signal<number | null>(null);
  private resumed = false;
  protected readonly trackable = signal(false);
  /** OP199: the player said nothing for PLAYER_SILENT_MS. */
  protected readonly cantPlay = signal(false);
  /** OP199: Try again presses, added to the player link so the frame really reloads. */
  private readonly retries = signal(0);

  private silentTimer: ReturnType<typeof setTimeout> | null = null;
  private saveThrottle = 0;
  /** Seconds played since the last save; drags add nothing (SEC64). */
  private played = 0;
  private lastSecs: number | null = null;

  /** SW47: the address of a video file on this site, or null for a player page (Bunny). */
  protected readonly fileUrl = computed<string | null>(() => {
    const raw = this.content().playback_url?.trim() ?? '';
    if (!/^\/(?!\/)[^?#]*\.(mp4|m4v|mov|webm)$/i.test(raw)) return null;
    const retry = this.retries();
    return retry ? `${raw}?retry=${retry}` : raw;
  });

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
    const retry = this.retries();
    try {
      const u = new URL(raw, window.location.origin);
      u.searchParams.set('autoplay', 'false');
      if (retry) u.searchParams.set('retry', String(retry));
      src = u.toString();
    } catch {
      src = raw + (raw.includes('?') ? '&' : '?') + 'autoplay=false' + (retry ? `&retry=${retry}` : '');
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
    const msg = data as { context?: string } & PlayerEvent;
    if (!msg || msg.context !== 'player.js') return;
    this.onPlayer(msg);
  };

  /** What the player tells, from Bunny's frame or from the file's own <video>. */
  private onPlayer(msg: PlayerEvent): void {
    if (msg.event === 'ready') {
      this.markTrackable(); // the player answers: no "can't play" message, even before the learner presses play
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
        const step = this.countPlayed(secs);
        this.current.set(secs);
        if (secs > this.maxSeen()) this.maxSeen.set(secs);
        if (step > 0) this.counted.set(Math.min(this.maxSeen(), this.counted() + step));
        this.emit();
        if (Date.now() - this.saveThrottle > 5000) { this.saveThrottle = Date.now(); this.flush(); }
      }
    } else if (msg.event === 'ended') {
      const dur = this.duration();
      if (dur > 0) {
        // The last moment before the end is played time too (the last timeupdate comes a little early).
        const step = this.countPlayed(dur);
        this.maxSeen.set(dur);
        if (step > 0) this.counted.set(Math.min(dur, this.counted() + step));
      }
      this.emit();
      this.flush();
    }
  }

  protected onFile(event: 'ready' | 'play' | 'timeupdate' | 'ended'): void {
    const v = this.file()?.nativeElement;
    if (!v) return;
    const duration = Number.isFinite(v.duration) ? v.duration : undefined;
    this.onPlayer({ event, value: { seconds: v.currentTime, duration } });
  }

  protected onFileError(): void {
    this.stopSilentTimer();
    this.cantPlay.set(true);
  }

  constructor() {
    window.addEventListener('message', this.onMessage);
    // Seed from saved progress (video progress: position/max_seen seconds).
    effect(() => {
      const p = this.progress();
      const dur = this.content().duration_seconds;
      if (p && 'max_seen_seconds' in p && dur) {
        this.duration.set(dur);
        this.maxSeen.set(p.max_seen_seconds ?? 0);
        untracked(() => this.counted.set(p.max_seen_seconds ?? 0)); // the server's own count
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
      this.stopSilentTimer();
    });
    // OP199: also when the frame never loads at all (no load event), the learner is told.
    this.startSilentTimer();
  }

  protected onFrameLoad(): void {
    this.subscribe();
    this.startSilentTimer();
  }

  /** OP199: a reloaded player starts over: it must answer again, and resumes at the saved point. */
  protected tryAgain(): void {
    this.cantPlay.set(false);
    this.trackable.set(false);
    this.resumed = false;
    this.lastSecs = null;
    this.retries.update((n) => n + 1);
    this.startSilentTimer();
  }

  private startSilentTimer(): void {
    this.stopSilentTimer();
    if (this.trackable()) return;
    this.silentTimer = setTimeout(() => {
      this.silentTimer = null;
      if (!this.trackable()) this.cantPlay.set(true);
    }, PLAYER_SILENT_MS);
  }

  private stopSilentTimer(): void {
    if (this.silentTimer) clearTimeout(this.silentTimer);
    this.silentTimer = null;
  }

  private markTrackable(): void {
    this.trackable.set(true);
    this.cantPlay.set(false);
    this.stopSilentTimer();
  }

  /**
   * Commands to the player go to any origin ('*'): they carry nothing private (which events to
   * send, where to seek), and the player's own origin can differ from playback_url after redirects.
   * What matters is that replies are only taken from this frame (onMessage, SEC75).
   */
  private subscribe(): void {
    const win = this.frame()?.nativeElement.contentWindow;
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
    const file = this.file()?.nativeElement;
    if (file) {
      file.currentTime = seconds;
      return;
    }
    this.frame()?.nativeElement.contentWindow?.postMessage(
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

  /**
   * OP200 (user 2026-12-04 a): the server's reply to one of this viewer's saves. When it counted
   * clearly less than was sent (the 2x limit, a lost save), the percent goes down to it.
   * Returns the new percent, or null when nothing changes.
   */
  serverCount(reply: PositionSaveReply | null, sent: PositionSaveBody): number | null {
    const before = this.sentCounted.get(sent);
    const server = reply?.counted_seconds;
    if (before == null || server == null || this.duration() <= 0) return null;
    const short = before - server;
    if (short <= 1) return null; // rounding on the server
    this.counted.set(Math.max(0, this.counted() - short));
    return (this.counted() / this.duration()) * 100;
  }

  private emit(): void {
    if (this.duration() > 0) this.engagementChange.emit((this.counted() / this.duration()) * 100);
  }
  /** Small forward steps are playing; a bigger jump is a drag and adds nothing. Returns the seconds played. */
  private countPlayed(secs: number): number {
    const last = this.lastSecs;
    this.lastSecs = secs;
    if (last == null) return 0;
    const step = secs - last;
    if (step > 0 && step <= 3) {
      this.played += step;
      return step;
    }
    return 0;
  }

  private flush(): void {
    const played = Math.round(this.played * 10) / 10;
    this.played = 0;
    const body = {
      position_seconds: Math.round(this.trackable() && this.lastSecs != null ? this.current() : this.maxSeen()),
      max_seen_seconds: Math.round(this.maxSeen()),
      played_seconds: played,
      time_spent_delta_seconds: 5,
    };
    this.sentCounted.set(body, this.counted());
    this.positionSave.emit(body);
  }
}
