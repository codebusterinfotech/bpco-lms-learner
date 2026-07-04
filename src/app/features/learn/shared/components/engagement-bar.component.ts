// src/app/features/learn/shared/components/engagement-bar.component.ts
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * 3px engagement progress bar for the sticky lesson info (design-tokens.md §5.1).
 * Emerald gradient fill up to current percent + a dashed marker at the threshold
 * percentage (e.g. 90% for video). No numeric label — the bar is the indicator.
 * The fill SNAPS (no transition) since it reflects saved progress, not scroll.
 */
@Component({
  selector: 'app-engagement-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="track" role="progressbar" [attr.aria-valuenow]="clamped()" aria-valuemin="0" aria-valuemax="100">
      <div class="fill" [style.width.%]="clamped()"></div>
      @if (threshold() != null && threshold()! < 100) {
        <span class="marker" [style.left.%]="threshold()!"></span>
      }
    </div>
  `,
  styles: [
    `
      .track {
        position: relative;
        height: 3px;
        border-radius: 999px;
        background: var(--lesson-info-bar-bg, #e2e8f0);
        overflow: visible;
      }
      .fill {
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, #34d399 0%, var(--lesson-info-bar-fill, #10b981) 100%);
        max-width: 100%;
      }
      .marker {
        position: absolute;
        top: -2px;
        bottom: -2px;
        width: 0;
        border-left: 1px dashed var(--lesson-info-bar-marker, #10b981);
        transform: translateX(-0.5px);
      }
    `,
  ],
})
export class EngagementBarComponent {
  /** Current engagement 0–100. */
  readonly percent = input.required<number>();
  /** Threshold percent for the dashed marker; null hides it. */
  readonly threshold = input<number | null>(null);
  protected readonly clamped = computed(() => Math.max(0, Math.min(100, this.percent())));
}
