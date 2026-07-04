// src/app/features/learn/shared/components/celebration-sparkles.component.ts
import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Four static gold sparkles for celebratory hero cards (design-tokens.md §11):
 * quiz passed (M12a/b) + course completion (M14). Absolutely positioned inside
 * the hero, pointer-events:none, no animation (would compete with the score
 * ring's meaning). NEVER rendered on failed states.
 */
@Component({
  selector: 'app-celebration-sparkles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (s of sparkles; track s.cls) {
      <svg class="spark" [class]="s.cls" [style.width.px]="s.size" [style.height.px]="s.size" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 0c.6 5.4 3.6 8.4 9 9-5.4.6-8.4 3.6-9 9-.6-5.4-3.6-8.4-9-9 5.4-.6 8.4-3.6 9-9z" />
      </svg>
    }
  `,
  styles: [
    `
      :host {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 1;
      }
      .spark {
        position: absolute;
        color: var(--sparkle-fg, #fbbf24);
      }
      .s1 { top: 10%; left: 8%; }
      .s2 { top: 16%; right: 10%; }
      .s3 { bottom: 22%; left: 12%; }
      .s4 { bottom: 14%; right: 14%; }
      @media (prefers-reduced-motion: reduce) {
        .spark { opacity: 0.9; }
      }
    `,
  ],
})
export class CelebrationSparklesComponent {
  protected readonly sparkles = [
    { cls: 's1', size: 18 },
    { cls: 's2', size: 16 },
    { cls: 's3', size: 14 },
    { cls: 's4', size: 12 },
  ];
}
