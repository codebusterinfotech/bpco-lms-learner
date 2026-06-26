// src/app/core/platform/platform.service.ts
import { Injectable } from '@angular/core';

export type Viewport = 'desktop' | 'tablet' | 'mobile';

/**
 * Reports viewport class for the fully-responsive learner UI:
 * desktop ≥1024px, tablet 768–1023px, mobile <768px (design-tokens.md breakpoints).
 * Unlike admin (desktop-first), every learner screen has a real mobile layout.
 */
@Injectable({ providedIn: 'root' })
export class PlatformService {
  get viewport(): Viewport {
    const w = window.innerWidth;
    if (w >= 1024) return 'desktop';
    if (w >= 768) return 'tablet';
    return 'mobile';
  }

  get isMobile(): boolean {
    return this.viewport === 'mobile';
  }
}
