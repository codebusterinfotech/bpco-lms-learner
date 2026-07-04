// src/app/features/learn/shared/components/score-ring.component.ts
import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  input,
  signal,
} from '@angular/core';

/**
 * 180px score gauge for quiz results (design-tokens §7.1, impl-notes §17).
 * Animates from empty to the final offset once on mount (600ms). Skips the
 * animation under prefers-reduced-motion. Pass/fail colour via tokens.
 * Dashoffset = 502.65 · (1 − score/100); r=80, stroke-width 12, rotated −90°.
 */
@Component({
  selector: 'app-score-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap" [class.wrap--fail]="!passed()">
      <svg class="ring-svg" viewBox="0 0 180 180" aria-hidden="true">
        <circle class="bg" cx="90" cy="90" r="80" />
        <circle class="fg" cx="90" cy="90" r="80" [style.stroke-dashoffset]="offset()" />
      </svg>
      <div class="center">
        <div class="score">{{ scorePercent() }}%</div>
        <div class="sub">{{ sublabel() }}</div>
      </div>
    </div>
  `,
  styles: [
    `
      .wrap {
        position: relative;
        width: 180px;
        height: 180px;
      }
      .ring-svg {
        width: 180px;
        height: 180px;
        transform: rotate(-90deg);
      }
      .bg,
      .fg {
        fill: none;
        stroke-width: 12;
        stroke-dasharray: 502.65;
      }
      .bg { stroke: var(--ring-pass-bg-stroke, #d1fae5); }
      .fg {
        stroke: var(--ring-pass-stroke, #10b981);
        stroke-linecap: round;
        transition: stroke-dashoffset var(--motion-ring-fill, 600ms cubic-bezier(0.4, 0, 0.2, 1));
      }
      .wrap--fail .bg { stroke: var(--ring-fail-bg-stroke, #fee2e2); }
      .wrap--fail .fg { stroke: var(--ring-fail-stroke, #dc2626); }
      .center {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
      }
      .score {
        font-size: 40px;
        font-weight: 800;
        color: var(--ring-pass-score-fg, #047857);
        line-height: 1;
      }
      .wrap--fail .score { color: var(--ring-fail-score-fg, #b91c1c); }
      .sub {
        font-size: var(--ring-sublabel-size, 11px);
        font-weight: var(--ring-sublabel-weight, 700);
        color: var(--ring-sublabel-fg, #64748b);
        text-transform: uppercase;
        letter-spacing: 0.06em;
      }
      @media (prefers-reduced-motion: reduce) {
        .fg { transition: none; }
      }
    `,
  ],
})
export class ScoreRingComponent {
  readonly scorePercent = input.required<number>();
  readonly passed = input.required<boolean>();
  readonly sublabel = input.required<string>();

  private readonly CIRCUMFERENCE = 502.65; // 2π·80
  private readonly target = computed(() => this.CIRCUMFERENCE * (1 - Math.min(this.scorePercent(), 100) / 100));
  protected readonly offset = signal(this.CIRCUMFERENCE); // starts empty

  constructor() {
    afterNextRender(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      // Reduced motion: jump straight to final; otherwise let CSS transition animate.
      if (reduce) this.offset.set(this.target());
      else requestAnimationFrame(() => this.offset.set(this.target()));
    });
  }
}
