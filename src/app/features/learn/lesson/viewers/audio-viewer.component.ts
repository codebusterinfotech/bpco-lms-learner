// src/app/features/learn/lesson/viewers/audio-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { PositionSaveBody, ProgressPayload } from '../../models/learner.models';

interface AudioContent { storage_url: string; duration_seconds: number; waveform_peaks: number[] }

/**
 * Audio/podcast viewer (L06 / M06). Simulated player with a waveform scrubber;
 * play advances position in real time and engagement = max_seen / duration (85%).
 * Transport controls (skip ±15s, playback speed, volume, fullscreen) drive the
 * simulated playhead — no real <audio> decoding. The purple gradient is the
 * fixed audio content-type identity (design-tokens §3.2), NOT the tenant brand;
 * controls are white / translucent-white to stay legible on it.
 */
@Component({
  selector: 'app-audio-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #card class="aud" [class.aud--fs]="isFullscreen()">
      <div class="aud-head">
        <div class="aud-art" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" /></svg>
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

      <div class="aud-controls">
        <button type="button" class="aud-ctrl aud-ctrl--skip" (click)="skip(-15)" aria-label="Skip back 15 seconds">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" /></svg>
          15
        </button>

        <button type="button" class="aud-play" (click)="toggle()" [attr.aria-label]="playing() ? 'Pause' : 'Play'">
          @if (playing()) {
            <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          } @else {
            <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4 20 12 7 20 7 4" /></svg>
          }
        </button>

        <button type="button" class="aud-ctrl aud-ctrl--skip" (click)="skip(15)" aria-label="Skip forward 15 seconds">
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
      /* Immersive audio identity card (L06 / design-tokens §3.2 --viewer-audio-bg).
         Purple is a FIXED content-type identity color, never tenant-branded. */
      .aud { position: relative; overflow: hidden; margin: 0 auto; padding: var(--space-7, 28px) var(--space-6, 28px) var(--space-6, 24px); color: #fff; border-radius: 14px; background: linear-gradient(135deg, #6b21a8 0%, #7c3aed 50%, #a855f7 100%); box-shadow: 0 16px 40px rgba(107, 33, 168, 0.28); }
      .aud::before { content: ''; position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 15% 20%, rgba(255, 255, 255, 0.15), transparent 55%), radial-gradient(circle at 85% 100%, rgba(255, 255, 255, 0.08), transparent 50%); }
      .aud > * { position: relative; }
      /* Fullscreen fallback (class mirrors the Fullscreen API state). */
      .aud--fs { display: flex; flex-direction: column; justify-content: center; height: 100vh; border-radius: 0; padding: 6vh 8vw; }

      .aud-head { display: flex; align-items: center; gap: 20px; margin-bottom: var(--space-6, 24px); text-align: left; }
      .aud-art { width: 96px; height: 96px; flex-shrink: 0; border-radius: 14px; display: grid; place-items: center; background: linear-gradient(135deg, rgba(255, 255, 255, 0.20) 0%, rgba(255, 255, 255, 0.06) 100%); border: 1px solid rgba(255, 255, 255, 0.18); color: rgba(255, 255, 255, 0.92); box-shadow: 0 8px 20px rgba(0, 0, 0, 0.22); }
      .aud-art svg { width: 42px; height: 42px; }
      .aud-info { flex: 1; min-width: 0; }
      .aud-eyebrow { font-size: 0.6875rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(255, 255, 255, 0.75); margin-bottom: 0.4375rem; }
      .aud-title { font-size: 1.25rem; font-weight: 800; line-height: 1.3; letter-spacing: -0.01em; color: #fff; }

      .wave { display: flex; align-items: center; gap: 3px; height: 56px; margin: 0 0 0.625rem; padding: 0 0.125rem; cursor: pointer; touch-action: none; }
      .bar { flex: 1; min-width: 2px; max-width: 5px; border-radius: 2px; background: rgba(255, 255, 255, 0.28); transition: background 120ms; }
      .bar--on { background: #fff; }
      .bar--play { background: #fff; box-shadow: 0 0 10px rgba(255, 255, 255, 0.85); }

      .aud-times { display: flex; justify-content: space-between; align-items: center; font-size: 0.75rem; font-weight: 600; color: rgba(255, 255, 255, 0.8); font-variant-numeric: tabular-nums; margin-bottom: var(--space-5, 18px); }

      .aud-controls { display: flex; align-items: center; gap: 0.4375rem; }
      .aud-ctrl { background: transparent; border: none; color: rgba(255, 255, 255, 0.85); cursor: pointer; padding: 0.5rem; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; }
      .aud-ctrl:hover { background: rgba(255, 255, 255, 0.12); color: #fff; }
      .aud-ctrl svg { width: 18px; height: 18px; }
      .aud-ctrl--skip { font-size: 0.6875rem; font-weight: 700; letter-spacing: -0.02em; padding: 0.4375rem 0.5rem; gap: 0.1875rem; font-variant-numeric: tabular-nums; }
      .aud-ctrl--skip svg { width: 15px; height: 15px; }

      .aud-play { width: 52px; height: 52px; border-radius: 50%; background: #fff; color: #7c3aed; border: none; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.28); margin: 0 0.375rem; transition: transform 150ms; }
      .aud-play:hover { transform: scale(1.06); }
      .aud-play svg { width: 22px; height: 22px; }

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
  readonly engagementChange = output<number>();
  readonly positionSave = output<PositionSaveBody>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');

  protected readonly current = signal(0);
  protected readonly maxSeen = signal(0);
  protected readonly playing = signal(false);
  protected readonly isFullscreen = signal(false);

  // Playback speed cycles through these multipliers; multiplies the sim tick rate.
  private readonly speeds = [1, 1.25, 1.5, 2];
  protected readonly speed = signal(1);
  protected readonly speedLabel = computed(() => `${this.speed()}x`);

  // Volume is cosmetic for the simulated player (no real audio), but fully wired.
  protected readonly volume = signal(0.8);
  protected readonly muted = signal(false);
  protected readonly isMuted = computed(() => this.muted() || this.volume() === 0);
  protected readonly volPct = computed(() => (this.muted() ? 0 : Math.round(this.volume() * 100)));

  private timer: ReturnType<typeof setInterval> | null = null;

  protected readonly duration = computed(() => this.content().duration_seconds || 1);
  protected readonly pct = computed(() => Math.min(100, (this.current() / this.duration()) * 100));
  protected readonly pctSeen = computed(() => Math.round((this.maxSeen() / this.duration()) * 100));
  protected readonly bars = computed(() => {
    const peaks = this.content().waveform_peaks;
    return peaks.length ? peaks : Array.from({ length: 48 }, (_, i) => 0.3 + 0.5 * Math.abs(Math.sin(i)));
  });
  protected readonly playIndex = computed(() =>
    Math.min(this.bars().length - 1, Math.floor((this.pct() / 100) * this.bars().length)),
  );

  private readonly onFsChange = (): void => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    this.isFullscreen.set(!!(document.fullscreenElement ?? doc.webkitFullscreenElement));
  };

  constructor() {
    // Seed playhead/max-seen from saved progress. emit() reads maxSeen()/duration(),
    // so it MUST be untracked — else seeking/skipping (writes current()/maxSeen())
    // would re-trigger this effect and snap the playhead back to the saved position.
    effect(() => {
      const p = this.progress();
      if (p && 'max_seen_seconds' in p) {
        this.current.set(p.position_seconds ?? 0);
        this.maxSeen.set(p.max_seen_seconds ?? 0);
        untracked(() => this.emit());
      }
    });
    document.addEventListener('fullscreenchange', this.onFsChange);
    document.addEventListener('webkitfullscreenchange', this.onFsChange as EventListener);
    this.destroyRef.onDestroy(() => {
      this.clear();
      document.removeEventListener('fullscreenchange', this.onFsChange);
      document.removeEventListener('webkitfullscreenchange', this.onFsChange as EventListener);
    });
  }

  protected toggle(): void { this.playing() ? this.clear() : this.play(); }
  private play(): void {
    if (this.timer) return;
    this.playing.set(true);
    // Tick advances by the current speed multiplier so faster speeds visibly move
    // the playhead faster (speed read live each tick — changing it needs no restart).
    this.timer = setInterval(() => {
      const n = Math.min(this.duration(), this.current() + this.speed());
      this.current.set(n);
      if (n > this.maxSeen()) this.maxSeen.set(n);
      this.emit();
      if (n >= this.duration()) this.clear();
    }, 1000);
  }
  private clear(): void {
    this.playing.set(false);
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  /** Skip ±delta seconds, clamped to [0, duration]. */
  protected skip(delta: number): void {
    const t = Math.max(0, Math.min(this.duration(), this.current() + delta));
    this.current.set(t);
    if (t > this.maxSeen()) this.maxSeen.set(t);
    this.emit();
    this.positionSave.emit({ position_seconds: Math.round(t), max_seen_seconds: Math.round(this.maxSeen()), time_spent_delta_seconds: 1 });
  }

  protected cycleSpeed(): void {
    const i = this.speeds.indexOf(this.speed());
    this.speed.set(this.speeds[(i + 1) % this.speeds.length]);
  }

  protected toggleMute(): void { this.muted.update((m) => !m); }
  protected onVolume(e: PointerEvent): void {
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    const v = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    this.volume.set(v);
    this.muted.set(v === 0);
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
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    const t = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * this.duration());
    this.current.set(t);
    if (t > this.maxSeen()) this.maxSeen.set(t);
    this.emit();
    this.positionSave.emit({ position_seconds: t, max_seen_seconds: this.maxSeen(), time_spent_delta_seconds: 3 });
  }

  private emit(): void { this.engagementChange.emit((this.maxSeen() / this.duration()) * 100); }
  protected clock(s: number): string {
    const m = Math.floor(s / 60);
    return `${m}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
  }
}
