// src/app/core/tenant/theme.service.ts
import { Injectable } from '@angular/core';

/**
 * Applies the tenant's brand color at runtime by overriding the
 * --color-tenant-brand CSS variables (design-tokens.md "Two-layer brand").
 * Derives hover / soft / focus-ring variants so every brand-bound surface
 * (CTAs, links, focus rings) follows the active tenant color. Passing null
 * reverts to the Elevity orange baseline.
 *
 * While a tenant color is applied, <html data-tenant-brand> is set so the
 * pre-login website look (.auth-shell--website) lets the tenant color through
 * (e.g. the accept-invite page).
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  applyTenantBrand(hexColor: string | null): void {
    const root = document.documentElement;
    if (!hexColor) {
      root.style.removeProperty('--color-tenant-brand');
      root.style.removeProperty('--color-tenant-brand-hover');
      root.style.removeProperty('--color-tenant-brand-soft');
      root.style.removeProperty('--color-tenant-brand-ring');
      root.removeAttribute('data-tenant-brand');
      return;
    }
    root.setAttribute('data-tenant-brand', '');
    root.style.setProperty('--color-tenant-brand', hexColor);
    root.style.setProperty(
      '--color-tenant-brand-hover',
      this.shade(hexColor, -0.1),
    );
    root.style.setProperty(
      '--color-tenant-brand-soft',
      this.mixWithWhite(hexColor, 0.85),
    );
    root.style.setProperty(
      '--color-tenant-brand-ring',
      this.toRgba(hexColor, 0.12),
    );
  }

  /** Darken (amount < 0) or lighten (amount > 0) a hex color toward black/white. */
  private shade(hex: string, amount: number): string {
    const { r, g, b } = this.parse(hex);
    const t = amount < 0 ? 0 : 255;
    const p = Math.abs(amount);
    const mix = (c: number) => Math.round((t - c) * p + c);
    return this.toHex(mix(r), mix(g), mix(b));
  }

  /** Tint toward white by `ratio` (0 = original, 1 = white). */
  private mixWithWhite(hex: string, ratio: number): string {
    const { r, g, b } = this.parse(hex);
    const mix = (c: number) => Math.round(c + (255 - c) * ratio);
    return this.toHex(mix(r), mix(g), mix(b));
  }

  private toRgba(hex: string, alpha: number): string {
    const { r, g, b } = this.parse(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  private parse(hex: string): { r: number; g: number; b: number } {
    const clean = hex.replace('#', '');
    const full =
      clean.length === 3
        ? clean
            .split('')
            .map((c) => c + c)
            .join('')
        : clean;
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
    };
  }

  private toHex(r: number, g: number, b: number): string {
    const h = (c: number) => c.toString(16).padStart(2, '0');
    return `#${h(r)}${h(g)}${h(b)}`;
  }
}
