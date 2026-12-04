// src/app/features/learn/lesson/viewers/audio-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, linkedSignal, output, signal, untracked, viewChild } from '@angular/core';
import type { PositionSaveBody, PositionSaveReply, ProgressPayload } from '../../models/learner.models';
import { LinkRenewal, type RenewContent } from './link-renewal';

interface AudioContent { storage_url: string; duration_seconds: number; waveform_peaks: number[]; thumbnail_url?: string | null }

/** Shipped default cover (public/audio-cover-default.svg) shown when a lesson has
 *  no thumbnail, or when its thumbnail fails to load. */
const DEFAULT_AUDIO_COVER = '/audio-cover-default.svg';

/**
 * Audio/podcast viewer (L06 / M06). Real playback via a hidden <audio> element
 * from a signed CDN link (SEC61), or the same-origin authed media URL without the
 * CDN (the session cookie rides along). NO crossorigin attribute: media plays from
 * another site without CORS, and adding it would make the same-origin case send no
 * cookie. A link that runs out mid-lesson is renewed quietly and playback carries on
 * from the same second (DEC-76). The whole UI is
 * driven off the element's events — play/pause, timeupdate, loadedmetadata,
 * ended, error. OP200: engagement = seconds really listened / duration, the server's own
 * count (a seek or skip adds nothing), corrected by each save's reply (serverCount). The backend ships
 * duration_seconds:null and waveform_peaks:[], so duration is taken from the
 * element (the source of truth) and the scrubber is a deterministic, full-width
 * synthetic waveform. The purple gradient is the fixed audio content-type
 * identity (design-tokens §3.2), NOT the tenant brand; controls are white /
 * translucent-white to stay legible on it.
 */
@Component({
  selector: 'app-audio-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.is-immersive]': 'immersive()' },
  template: `
    <div #card class="aud" [class.aud--fs]="isFullscreen()">
      <!-- Signed CDN link or same-origin authed media: DO NOT add crossorigin (see above). -->
      <audio
        #media
        class="aud-media"
        preload="metadata"
        [src]="src()"
        (loadedmetadata)="onLoadedMetadata()"
        (timeupdate)="onTimeUpdate()"
        (play)="onPlay()"
        (pause)="onPause()"
        (ended)="onEnded()"
        (error)="onError()"
      ></audio>

      <div class="aud-head">
        <div class="aud-art" aria-hidden="true">
          <img class="aud-art-img" [src]="artUrl()" alt="" (error)="onArtError()" />
        </div>
        <div class="aud-info">
          <div class="aud-eyebrow">Audio lesson</div>
          <h3 class="aud-title">{{ title() }}</h3>
        </div>
      </div>

      <div class="wave" role="slider" aria-label="Seek" tabindex="0" [attr.aria-valuenow]="pctSeen()" (pointerdown)="onSeek($event)">
        @for (p of bars(); track $index) {
          <span
            class="bar"
            [class.bar--on]="($index / bars().length) * 100 <= pct()"
            [class.bar--play]="playing() && $index === playIndex()"
            [style.height.%]="20 + p * 80"
          ></span>
        }
      </div>

      <div class="aud-times">
        <span>{{ clock(current()) }}</span>
        <span>{{ clock(duration()) }}</span>
      </div>

      @if (error()) {
        <p class="aud-error" role="alert">We couldn't load this audio.</p>
      }

      <div class="aud-controls">
        <button type="button" class="aud-ctrl aud-ctrl--skip" (click)="skip(-15)" [disabled]="error()" aria-label="Skip back 15 seconds">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" /></svg>
          15
        </button>

        <button type="button" class="aud-play" (click)="toggle()" [disabled]="error()" [attr.aria-label]="playing() ? 'Pause' : 'Play'">
          @if (playing()) {
            <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          } @else {
            <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4 20 12 7 20 7 4" /></svg>
          }
        </button>

        <button type="button" class="aud-ctrl aud-ctrl--skip" (click)="skip(15)" [disabled]="error()" aria-label="Skip forward 15 seconds">
          15
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></svg>
        </button>

        <span class="aud-spacer"></span>

        <button type="button" class="aud-chip" (click)="cycleSpeed()" [attr.aria-label]="'Playback speed ' + speedLabel()">{{ speedLabel() }}</button>

        <div class="aud-volume">
          <button type="button" (click)="toggleMute()" [attr.aria-label]="isMuted() ? 'Unmute' : 'Mute'">
            @if (isMuted()) {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><line x1="23" y1="9" x2="17" y2="15" /><line x1="17" y1="9" x2="23" y2="15" /></svg>
            } @else {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.54 8.46a5 5 0 0 1 0 7.07" /><path d="M19.07 4.93a10 10 0 0 1 0 14.14" /></svg>
            }
          </button>
          <span class="aud-vol-bar" role="slider" aria-label="Volume" [attr.aria-valuenow]="volPct()" (pointerdown)="onVolume($event)">
            <span class="aud-vol-fill" [style.width.%]="volPct()"></span>
          </span>
        </div>

        <button type="button" class="aud-ctrl" (click)="toggleFullscreen()" [attr.aria-label]="isFullscreen() ? 'Exit fullscreen' : 'Fullscreen'">
          @if (isFullscreen()) {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" /></svg>
          } @else {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" /></svg>
          }
        </button>
      </div>
    </div>
  `,
  styles: [
    `
      :host { display: block; }
      /* Mobile immersive: the viewer fills the whole stage; the purple gradient
         goes edge-to-edge (no rounded card / drop shadow) with the player centred. */
      :host(.is-immersive) { display: flex; height: 100%; }
      :host(.is-immersive) .aud { flex: 1; width: 100%; margin: 0; border-radius: 0; box-shadow: none; display: flex; flex-direction: column; justify-content: center; }
      /* Immersive audio identity card (L06 / design-tokens §3.2 --viewer-audio-bg).
         Purple is a FIXED content-type identity color, never tenant-branded. */
      .aud { position: relative; overflow: hidden; margin: 0 auto; padding: var(--space-7, 28px) var(--space-6, 28px) var(--space-6, 24px); color: #fff; border-radius: 14px; background: linear-gradient(135deg, #6b21a8 0%, #7c3aed 50%, #a855f7 100%); box-shadow: 0 16px 40px rgba(107, 33, 168, 0.28); }
      .aud::before { content: ''; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 15% 20%, rgba(255, 255, 255, 0.15), transparent 55%), radial-gradient(circle at 85% 100%, rgba(255, 255, 255, 0.08), transparent 50%); }
      .aud > * { position: relative; }
      /* The real <audio> is hidden — it is a decode/transport surface only; the UI
         is the purple card. (display:none keeps it fully functional for playback.) */
      .aud-media { display: none; }
      /* Fullscreen fallback (class mirrors the Fullscreen API state). */
      .aud--fs { display: flex; flex-direction: column; justify-content: center; height: 100vh; border-radius: 0; padding: 6vh 8vw; }

      .aud-head { display: flex; align-items: center; gap: 20px; margin-bottom: var(--space-6, 24px); text-align: left; }
      .aud-art { width: 96px; height: 96px; flex-shrink: 0; border-radius: 14px; overflow: hidden; display: grid; place-items: center; background: linear-gradient(135deg, rgba(255, 255, 255, 0.20) 0%, rgba(255, 255, 255, 0.06) 100%); border: 1px solid rgba(255, 255, 255, 0.18); color: rgba(255, 255, 255, 0.92); box-shadow: 0 8px 20px rgba(0, 0, 0, 0.22); }
      .aud-art-img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .aud-info { flex: 1; min-width: 0; }
      .aud-eyebrow { font-size: 0.6875rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(255, 255, 255, 0.75); margin-bottom: 0.4375rem; }
      .aud-title { font-size: 1.25rem; font-weight: 800; line-height: 1.3; letter-spacing: -0.01em; color: #fff; }

      /* Full-width waveform: bars flex to fill the container edge-to-edge (no
         max-width cap — a short/empty peak list must not leave half the track blank). */
      .wave { display: flex; align-items: center; gap: 3px; height: 56px; margin: 0 0 0.625rem; padding: 0 0.125rem; cursor: pointer; touch-action: none; }
      .bar { flex: 1 1 0; min-width: 2px; border-radius: 2px; background: rgba(255, 255, 255, 0.28); transition: background 120ms; }
      .bar--on { background: #fff; }
      .bar--play { background: #fff; box-shadow: 0 0 10px rgba(255, 255, 255, 0.85); }

      .aud-times { display: flex; justify-content: space-between; align-items: center; font-size: 0.75rem; font-weight: 600; color: rgba(255, 255, 255, 0.8); font-variant-numeric: tabular-nums; margin-bottom: var(--space-5, 18px); }

      /* Subtle inline load-failure note (keeps the purple identity card intact). */
      .aud-error { display: flex; align-items: center; gap: 0.5rem; margin: 0 0 var(--space-5, 18px); font-size: 0.8125rem; font-weight: 600; color: rgba(255, 255, 255, 0.92); background: rgba(0, 0, 0, 0.18); border: 1px solid rgba(255, 255, 255, 0.22); border-radius: 8px; padding: 0.5rem 0.75rem; }

      .aud-controls { display: flex; align-items: center; gap: 0.4375rem; }
      .aud-ctrl { background: transparent; border: none; color: rgba(255, 255, 255, 0.85); cursor: pointer; padding: 0.5rem; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; }
      .aud-ctrl:hover { background: rgba(255, 255, 255, 0.12); color: #fff; }
      .aud-ctrl svg { width: 18px; height: 18px; }
      .aud-ctrl--skip { font-size: 0.6875rem; font-weight: 700; letter-spacing: -0.02em; padding: 0.4375rem 0.5rem; gap: 0.1875rem; font-variant-numeric: tabular-nums; }
      .aud-ctrl--skip svg { width: 15px; height: 15px; }

      .aud-play { width: 52px; height: 52px; border-radius: 50%; background: #fff; color: #7c3aed; border: none; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.28); margin: 0 0.375rem; transition: transform 150ms; }
      .aud-play:hover { transform: scale(1.06); }
      .aud-play svg { width: 22px; height: 22px; }
      /* Disabled transport when the media failed to load. */
      .aud-ctrl:disabled, .aud-play:disabled { opacity: 0.45; cursor: not-allowed; }
      .aud-ctrl:disabled:hover { background: transparent; }
      .aud-play:disabled:hover { transform: none; }

      .aud-spacer { flex: 1; }

      .aud-chip { padding: 0.375rem 0.5625rem; border-radius: 6px; background: rgba(255, 255, 255, 0.14); font-size: 0.6875rem; font-weight: 700; color: #fff; cursor: pointer; border: none; font-variant-numeric: tabular-nums; }
      .aud-chip:hover { background: rgba(255, 255, 255, 0.24); }

      .aud-volume { display: inline-flex; align-items: center; gap: 0.4375rem; padding: 0.375rem 0.5625rem; background: rgba(255, 255, 255, 0.12); border-radius: 6px; }
      .aud-volume button { background: transparent; border: none; padding: 0; display: inline-flex; align-items: center; cursor: pointer; color: rgba(255, 255, 255, 0.9); }
      .aud-volume svg { width: 13px; height: 13px; }
      .aud-vol-bar { position: relative; width: 44px; height: 3px; border-radius: 999px; background: rgba(255, 255, 255, 0.28); cursor: pointer; touch-action: none; }
      .aud-vol-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 999px; background: #fff; }

      @media (max-width: 560px) {
        .aud { padding: var(--space-5, 20px) var(--space-4, 16px); }
        .aud-head { flex-direction: column; text-align: center; gap: 14px; }
        .aud-info { text-align: center; }
        .aud-art { width: 120px; height: 120px; border-radius: 18px; }
        .aud-art svg { width: 52px; height: 52px; }
        .aud-controls { flex-wrap: wrap; justify-content: center; }
        .aud-spacer { display: none; }
      }
    `,
  ],
})
export class AudioViewerComponent {
  readonly content = input.required<AudioContent>();
  readonly progress = input<ProgressPayload | null>(null);
  readonly title = input('Audio lesson');
  /** Mobile immersive stage: fill the stage edge-to-edge (no rounded card). */
  readonly immersive = input(false);
  /** Fresh lesson content when the file link has run out (SEC61). */
  readonly renewContent = input<RenewContent<AudioContent> | null>(null);
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');
  private readonly media = viewChild<ElementRef<HTMLAudioElement>>('media');

  /** The file link in use: the lesson's, or a renewed one (DEC-76). */
  protected readonly src = linkedSignal(() => this.content().storage_url);
  private readonly renewal = new LinkRenewal<AudioContent>(() => this.renewContent());
  /** Where to carry on once a renewed link is ready. */
  private resumeAt: { at: number; play: boolean } | null = null;

  protected readonly current = signal(0);
  protected readonly maxSeen = signal(0);
  /** OP200: seconds the server will count: grows only by seconds really listened, never past maxSeen. */
  private readonly counted = signal(0);
  /** What `counted` was when each save was sent, to compare with the server's reply. */
  private readonly sentCounted = new WeakMap<object, number>();
  protected readonly playing = signal(false);
  protected readonly isFullscreen = signal(false);
  protected readonly error = signal(false);
  // Cover art: the lesson thumbnail when present, else the shipped default cover;
  // an <img> load failure (broken thumbnail) also falls back to the default.
  protected readonly artError = signal(false);
  protected readonly artUrl = computed(() => {
    const t = this.content().thumbnail_url;
    return t && !this.artError() ? t : DEFAULT_AUDIO_COVER;
  });
  protected onArtError(): void { this.artError.set(true); }
  // Real element duration (source of truth — the backend sends duration_seconds:null).
  private readonly realDuration = signal(0);

  // Playback speed cycles through these multipliers; applied to media.playbackRate.
  private readonly speeds = [1, 1.25, 1.5, 2];
  protected readonly speed = signal(1);
  protected readonly speedLabel = computed(() => `${this.speed()}x`);

  protected readonly volume = signal(0.8);
  protected readonly muted = signal(false);
  protected readonly isMuted = computed(() => this.muted() || this.volume() === 0);
  protected readonly volPct = computed(() => (this.muted() ? 0 : Math.round(this.volume() * 100)));

  // Guards the one-time playhead seed from saved progress (see the effect below).
  private seeded = false;

  // Element duration wins; fall back to the (usually null) backend value, then 1
  // so the clock/percent math never divides by zero before metadata arrives.
  protected readonly duration = computed(() => this.realDuration() || this.content().duration_seconds || 1);
  protected readonly pct = computed(() => Math.min(100, (this.current() / this.duration()) * 100));
  protected readonly pctSeen = computed(() => Math.round((this.maxSeen() / this.duration()) * 100));
  // Real peaks are usually empty on live data, so synthesize a FULL-WIDTH,
  // deterministic bar set (fixed pattern by index — computed once, memoized by the
  // computed; NOT Math.random, which would jitter every render). Real peaks, when
  // present, are used verbatim.
  protected readonly bars = computed(() => {
    const peaks = this.content().waveform_peaks;
    if (peaks.length) return peaks;
    const N = 64;
    return Array.from({ length: N }, (_, i) => {
      const v = 0.55 + 0.28 * Math.sin(i * 0.45) + 0.14 * Math.sin(i * 0.17 + 1.3) + 0.08 * Math.sin(i * 0.91 + 0.5);
      return Math.max(0.12, Math.min(1, v));
    });
  });
  protected readonly playIndex = computed(() =>
    Math.min(this.bars().length - 1, Math.floor((this.pct() / 100) * this.bars().length)),
  );

  private mediaEl(): HTMLAudioElement | null {
    return this.media()?.nativeElement ?? null;
  }

  private readonly onFsChange = (): void => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    this.isFullscreen.set(!!(document.fullscreenElement ?? doc.webkitFullscreenElement));
  };

  constructor() {
    // Seed engagement + playhead from saved progress. The playhead seek is deferred
    // until metadata is ready (realDuration set) so the seek target is valid; it runs
    // exactly once (`seeded`). emit() reads maxSeen()/duration(), so ALL reads/writes
    // stay inside untracked() — the effect must depend ONLY on progress()/realDuration()
    // or seeking/timeupdate (which write current()/maxSeen()) would re-trigger it and
    // snap the playhead back to the saved position.
    effect(() => {
      const p = this.progress();
      const ready = this.realDuration() > 0;
      if (!p || !('max_seen_seconds' in p)) return;
      untracked(() => {
        this.maxSeen.set(Math.max(this.maxSeen(), p.max_seen_seconds ?? 0));
        this.counted.set(Math.max(this.counted(), p.max_seen_seconds ?? 0)); // the server's own count
        if (ready && !this.seeded) {
          this.seeded = true;
          const pos = p.position_seconds ?? 0;
          this.current.set(pos);
          const el = this.mediaEl();
          if (el) { try { el.currentTime = pos; } catch { /* seek before seekable */ } }
        }
        this.emit();
      });
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('fullscreenchange', this.onFsChange);
      document.addEventListener('webkitfullscreenchange', this.onFsChange as EventListener);
      this.destroyRef.onDestroy(() => {
        document.removeEventListener('fullscreenchange', this.onFsChange);
        document.removeEventListener('webkitfullscreenchange', this.onFsChange as EventListener);
      });
    }
  }

  // ---- Transport (all state derives from the element's events) ----------------
  protected toggle(): void {
    const el = this.mediaEl();
    if (!el || this.error()) return;
    if (el.paused) {
      // play() rejects when the browser blocks autoplay; fall back to a paused
      // state (the 'play' event never fires, so `playing` correctly stays false).
      const started = el.play();
      if (started && typeof started.then === 'function') {
        started.catch(() => this.playing.set(false));
      }
    } else {
      el.pause();
    }
  }

  protected onLoadedMetadata(): void {
    const el = this.mediaEl();
    if (!el) return;
    this.error.set(false);
    if (Number.isFinite(el.duration) && el.duration > 0) this.realDuration.set(el.duration);
    // Push the current UI state onto the freshly-ready element.
    el.volume = this.volume();
    el.muted = this.muted();
    el.playbackRate = this.speed();
    // A renewed link: back to the same second, playing again if it was playing.
    const resume = this.resumeAt;
    this.resumeAt = null;
    if (resume) {
      try { el.currentTime = resume.at; } catch { /* seek before seekable */ }
      if (resume.play) el.play()?.catch(() => this.playing.set(false));
    }
  }

  protected onTimeUpdate(): void {
    const el = this.mediaEl();
    if (!el) return;
    const t = el.currentTime;
    this.current.set(t);
    // Small forward steps are listening; a bigger jump is a seek or skip and adds nothing (SEC64).
    const last = this.lastTime;
    this.lastTime = t;
    const step = last != null && t - last > 0 && t - last <= 3 ? t - last : 0;
    this.played += step;
    if (t > this.maxSeen()) this.maxSeen.set(t);
    if (step > 0) this.counted.set(Math.min(this.maxSeen(), this.counted() + step));
    this.emit();
    // Regular saves while playing: the server checks listened time against real time.
    if (Date.now() - this.saveThrottle > 5000) { this.saveThrottle = Date.now(); this.savePosition(5); }
  }

  /** Saves the latest position now, so Mark Complete does not wait for the next regular save. */
  flushPosition(): void { this.savePosition(1); }

  protected onPlay(): void { this.playing.set(true); }

  protected onPause(): void {
    this.playing.set(false);
    this.savePosition(1);
  }

  protected onEnded(): void {
    this.playing.set(false);
    const d = this.duration();
    // The last moment before the end is listened time too (the last timeupdate comes a little early).
    const last = this.lastTime;
    const step = last != null && d - last > 0 && d - last <= 3 ? d - last : 0;
    this.played += step;
    this.lastTime = d;
    this.current.set(d);
    this.maxSeen.set(d);
    if (step > 0) this.counted.set(Math.min(d, this.counted() + step));
    this.emit();
    this.savePosition(1);
  }

  /** The file stopped loading: renew the link once and carry on, else show the error. */
  protected onError(): void {
    const failed = this.src();
    const resume = { at: this.mediaEl()?.currentTime || this.current(), play: this.playing() };
    this.playing.set(false);
    void this.renewal.renew().then((fresh) => {
      if (this.src() !== failed) return;
      if (fresh?.storage_url && fresh.storage_url !== failed) {
        this.resumeAt = resume;
        this.src.set(fresh.storage_url);
        return;
      }
      this.error.set(true);
    });
  }

  /** Skip ±delta seconds, clamped to [0, duration]; timeupdate then flows the UI. */
  protected skip(delta: number): void {
    const el = this.mediaEl();
    if (!el || this.error()) return;
    const t = Math.max(0, Math.min(this.duration(), el.currentTime + delta));
    el.currentTime = t;
    this.current.set(t);
    this.lastTime = t; // OP200: listening carries on from here; the jump itself counts nothing
    if (t > this.maxSeen()) this.maxSeen.set(t);
    this.emit();
    this.savePosition(1);
  }

  protected cycleSpeed(): void {
    const i = this.speeds.indexOf(this.speed());
    const next = this.speeds[(i + 1) % this.speeds.length];
    this.speed.set(next);
    const el = this.mediaEl();
    if (el) el.playbackRate = next;
  }

  protected toggleMute(): void {
    this.muted.update((m) => !m);
    const el = this.mediaEl();
    if (el) el.muted = this.muted();
  }

  protected onVolume(e: PointerEvent): void {
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    const v = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    this.volume.set(v);
    this.muted.set(v === 0);
    const audio = this.mediaEl();
    if (audio) { audio.volume = v; audio.muted = v === 0; }
  }

  protected toggleFullscreen(): void {
    const el = this.card().nativeElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
    const doc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
    const active = document.fullscreenElement ?? doc.webkitFullscreenElement;
    try {
      if (active) {
        const exit = document.exitFullscreen?.bind(document) ?? doc.webkitExitFullscreen?.bind(doc);
        void exit?.();
      } else {
        const req = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el);
        void req?.();
      }
    } catch {
      // Fullscreen API unsupported (older iOS Safari): no-op fallback — card stays inline.
    }
  }

  protected onSeek(e: PointerEvent): void {
    const el = this.mediaEl();
    if (!el || this.error()) return;
    const track = e.currentTarget as HTMLElement;
    const r = track.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * this.duration();
    el.currentTime = t;
    this.current.set(t);
    this.lastTime = t; // OP200: listening carries on from here; the jump itself counts nothing
    if (t > this.maxSeen()) this.maxSeen.set(t);
    this.emit();
    this.savePosition(3);
  }

  private emit(): void { this.engagementChange.emit((this.counted() / this.duration()) * 100); }

  /**
   * OP200 (user 2026-12-04 a): the server's reply to one of this viewer's saves. When it counted
   * clearly less than was sent (the 2x limit, a lost save), the percent goes down to it.
   * Returns the new percent, or null when nothing changes.
   */
  serverCount(reply: PositionSaveReply | null, sent: PositionSaveBody): number | null {
    const before = this.sentCounted.get(sent);
    const server = reply?.counted_seconds;
    if (before == null || server == null) return null;
    const short = before - server;
    if (short <= 1) return null; // rounding on the server
    this.counted.set(Math.max(0, this.counted() - short));
    return (this.counted() / this.duration()) * 100;
  }

  private saveThrottle = 0;
  /** Seconds listened since the last save; seeks and skips add nothing (SEC64). */
  private played = 0;
  private lastTime: number | null = null;

  private savePosition(delta: number): void {
    const played = Math.round(this.played * 10) / 10;
    this.played = 0;
    const body = {
      position_seconds: Math.round(this.current()),
      max_seen_seconds: Math.round(this.maxSeen()),
      played_seconds: played,
      time_spent_delta_seconds: delta,
    };
    this.sentCounted.set(body, this.counted());
    this.positionSave.emit(body);
  }

  protected clock(s: number): string {
    const m = Math.floor(s / 60);
    return `${m}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
  }
}
