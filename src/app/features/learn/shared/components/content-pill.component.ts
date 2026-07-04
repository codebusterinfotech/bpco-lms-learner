// src/app/features/learn/shared/components/content-pill.component.ts
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ContentType } from '../../models/learner.models';
import { CONTENT_TYPE_META } from '../../tokens/content-types';

/**
 * Content-type identity pill (design-tokens.md §3.1). Colour is bound from the
 * locked --pill-{key}-* tokens; a 12px leading Lucide-style icon sits inside.
 * Never per-tenant. Used in library cards, sticky lesson info, curriculum rows,
 * and prerequisite checklists.
 */
@Component({
  selector: 'app-content-pill',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="pill"
      [style.background]="'var(--pill-' + meta().key + '-bg)'"
      [style.color]="'var(--pill-' + meta().key + '-fg)'"
      [attr.aria-label]="meta().aria"
    >
      <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        @switch (type()) {
          @case ('video') { <polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none" /> }
          @case ('pdf') { <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /> }
          @case ('text') { <line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="18" x2="14" y2="18" /> }
          @case ('audio') { <path d="M3 13v-1a9 9 0 0 1 18 0v1" /><rect x="17" y="12" width="4" height="7" rx="1.5" /><rect x="3" y="12" width="4" height="7" rx="1.5" /> }
          @case ('gallery') { <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.8" /><path d="m21 16-5-5L5 22" /> }
          @case ('youtube') { <rect x="2" y="5" width="20" height="14" rx="4" /><polygon points="10 9 15.5 12 10 15 10 9" fill="currentColor" stroke="none" /> }
          @case ('external_link') { <path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /> }
          @case ('quiz') { <circle cx="12" cy="12" r="9.5" /><path d="M9.2 9.2a3 3 0 0 1 5.6 1c0 2-2.8 2.6-2.8 2.6" /><line x1="12" y1="17" x2="12.01" y2="17" /> }
        }
      </svg>
      @if (showLabel()) { <span class="label">{{ meta().label }}</span> }
    </span>
  `,
  styles: [
    `
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        border-radius: 999px;
        padding: 3px 9px;
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        line-height: 1;
        white-space: nowrap;
      }
      .ico {
        width: 12px;
        height: 12px;
        flex: 0 0 auto;
      }
    `,
  ],
})
export class ContentPillComponent {
  readonly type = input.required<ContentType>();
  readonly showLabel = input(true);
  protected readonly meta = computed(() => CONTENT_TYPE_META[this.type()]);
}
