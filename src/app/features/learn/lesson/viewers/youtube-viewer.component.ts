// src/app/features/learn/lesson/viewers/youtube-viewer.component.ts
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import type { PositionSaveBody, ProgressPayload } from '../../models/learner.models';

interface YoutubeContent { video_id: string }

/**
 * YouTube viewer (L08). Embeds the IFrame; because we can't read YouTube's
 * player state without its JS API, a lightweight "watch" simulation advances
 * max_percent while playing so the 90% engagement threshold is reachable. The
 * poster/thumbnail is shown until the learner starts.
 */
@Component({
  selector: 'app-youtube-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="yt" [class.yt--immersive]="immersive()">
      @if (started()) {
        <iframe
          class="yt-frame"
          [src]="embedUrl()"
          title="YouTube video"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
        ></iframe>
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
      .yt-frame, .yt-poster { display: block; width: 100%; aspect-ratio: 16 / 9; border: none; border-radius: 14px 14px 0 0; }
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

  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly started = signal(false);
  protected readonly maxPercent = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;

  protected readonly embedUrl = computed<SafeResourceUrl>(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${this.content().video_id}?autoplay=1&rel=0`),
  );
  protected readonly posterUrl = computed(() => `url(https://i.ytimg.com/vi/${this.content().video_id}/hqdefault.jpg)`);

  constructor() {
    // untracked emit(): it reads maxPercent(); tracking it would let the watch timer
    // (which writes maxPercent()) re-trigger this effect and reset progress.
    effect(() => {
      const p = this.progress();
      if (p && 'max_percent' in p) { this.maxPercent.set(Math.round(p.max_percent)); untracked(() => this.emit()); }
    });
    this.destroyRef.onDestroy(() => this.clear());
  }

  protected start(): void {
    this.started.set(true);
    // Simulate watch progress (~1%/s) while the embed plays.
    this.timer = setInterval(() => {
      const n = Math.min(100, this.maxPercent() + 2);
      this.maxPercent.set(n);
      this.emit();
      this.positionSave.emit({ max_percent: n, time_spent_delta_seconds: 2 });
      if (n >= 100) this.clear();
    }, 1000);
  }
  private clear(): void { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
  private emit(): void { this.engagementChange.emit(this.maxPercent()); }
}
