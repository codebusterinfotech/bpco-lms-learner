// src/app/features/coming-soon/coming-soon.component.ts
import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/**
 * Stand-in for authenticated learner areas whose modules haven't landed yet
 * (Courses / Catalog / Certificates / Search). Keeps the app shell nav fully
 * navigable in Module 2. Reads `data.title` for the heading.
 */
@Component({
  selector: 'app-coming-soon',
  template: `
    <div class="lp">
      <div class="cs">
        <span class="cs-badge">Coming soon</span>
        <h1 class="cs-title">{{ title }}</h1>
        <p class="cs-body">This area arrives in a later module.</p>
      </div>
    </div>
  `,
  styles: [
    `
      .cs {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--space-3);
        min-height: 55vh;
        text-align: center;
      }
      .cs-badge {
        font-size: var(--text-xs);
        font-weight: var(--weight-semibold);
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--color-tenant-brand-hover);
        background: var(--color-tenant-brand-soft);
        padding: var(--space-1) var(--space-3);
        border-radius: var(--radius-full);
      }
      .cs-title {
        font-size: var(--text-xl);
        color: var(--color-text);
      }
      .cs-body {
        margin: 0;
        color: var(--color-text-muted);
      }
    `,
  ],
})
export class ComingSoonComponent {
  private route = inject(ActivatedRoute);
  protected readonly title = this.route.snapshot.data['title'] ?? 'Coming soon';
}
