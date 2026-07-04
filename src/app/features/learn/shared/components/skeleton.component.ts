// src/app/features/learn/shared/components/skeleton.component.ts
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Shimmer skeleton block (design-tokens.md §12.2). The `shimmer` keyframe is
 * defined globally in styles/learn/_states.scss. Compose several for a card
 * skeleton; use `radius`/`width`/`height` inputs for shape.
 */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="sk" [style.width]="width()" [style.height]="height()" [style.border-radius]="radius()"></span>`,
  styles: [
    `
      .sk {
        display: block;
        background: linear-gradient(
          90deg,
          var(--skeleton-base, #f1f5f9) 25%,
          var(--skeleton-highlight, #fafaf7) 37%,
          var(--skeleton-base, #f1f5f9) 63%
        );
        background-size: 200% 100%;
        animation: shimmer 1400ms ease-in-out infinite;
      }
      @media (prefers-reduced-motion: reduce) {
        .sk {
          animation: none;
        }
      }
    `,
  ],
})
export class SkeletonComponent {
  readonly width = input('100%');
  readonly height = input('16px');
  readonly radius = input('8px');
}
