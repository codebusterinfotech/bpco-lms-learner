// src/app/shared/components/placeholder/placeholder.component.ts
import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/**
 * Temporary stand-in for the Module 1 auth screens that haven't been built yet.
 * Reads { screen, hint } from the route's `data` so each path shows what it will
 * become. Replace the route's loadComponent with the real component as screens
 * land (see app.routes.ts).
 */
@Component({
  selector: 'app-placeholder',
  template: `
    <div class="placeholder">
      <span class="badge">Coming next</span>
      <h1>{{ screen }}</h1>
      <p>This screen is part of Module 1 and will be implemented from its mockup.</p>
      @if (hint) {
        <code>src/app/{{ hint }}</code>
      }
    </div>
  `,
  styles: [
    `
      .placeholder {
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-3);
      }
      .badge {
        font-size: var(--text-xs);
        font-weight: var(--weight-semibold);
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--color-primary);
        background: var(--color-primary-soft);
        padding: var(--space-1) var(--space-3);
        border-radius: var(--radius-full);
      }
      h1 {
        font-size: var(--text-xl);
        color: var(--color-text);
      }
      p {
        margin: 0;
        color: var(--color-text-muted);
        font-size: var(--text-base);
      }
      code {
        font-family: var(--font-mono);
        font-size: var(--text-xs);
        color: var(--color-text-muted);
        background: var(--color-surface-alt);
        padding: var(--space-1) var(--space-2);
        border-radius: var(--radius-sm);
      }
    `,
  ],
})
export class PlaceholderComponent {
  private route = inject(ActivatedRoute);
  protected readonly screen =
    this.route.snapshot.data['screen'] ?? 'Screen';
  protected readonly hint = this.route.snapshot.data['hint'] ?? '';
}
