// src/app/core/tenant/tenant-context.service.ts
import { Injectable } from '@angular/core';

/**
 * Resolves the auth surface from window.location.hostname (implementation-notes.md §1).
 * The learner UI is served from TWO origins:
 *   - Tenant subdomain: acme.elevityhub.com / acme.localtest.me → tenant 'acme'
 *   - Central:          elevityhub.com / localhost              → no tenant
 * Components branch on isCentral / isTenant. Cross-origin redirects use
 * buildTenantUrl() / buildCentralUrl() (implementation-notes.md §5).
 */
@Injectable({ providedIn: 'root' })
export class TenantContextService {
  private readonly _subdomain: string | null;
  private readonly _isCentral: boolean;

  constructor() {
    const host = window.location.hostname;
    const parts = host.split('.');

    if (parts.length >= 3) {
      const candidate = parts[0].toLowerCase();
      if (['www', 'api'].includes(candidate)) {
        this._subdomain = null;
        this._isCentral = true;
      } else {
        this._subdomain = candidate;
        this._isCentral = false;
      }
    } else {
      // 'elevityhub.com' or 'localhost' → central
      this._subdomain = null;
      this._isCentral = true;
    }
  }

  get subdomain(): string | null {
    return this._subdomain;
  }

  get isCentral(): boolean {
    return this._isCentral;
  }

  get isTenant(): boolean {
    return !this._isCentral;
  }

  /** Absolute URL on a tenant subdomain, e.g. https://acme.elevityhub.com/auth/callback?... */
  buildTenantUrl(subdomain: string, path: string): string {
    const protocol = window.location.protocol;
    const port = window.location.port ? `:${window.location.port}` : '';
    return `${protocol}//${subdomain}.${this.extractTld()}${port}${path}`;
  }

  /** Absolute URL on the central origin, e.g. https://elevityhub.com/login */
  buildCentralUrl(path: string): string {
    const protocol = window.location.protocol;
    const port = window.location.port ? `:${window.location.port}` : '';
    return `${protocol}//${this.extractTld()}${port}${path}`;
  }

  /** The registrable domain, e.g. 'elevityhub.com' or 'localtest.me' (or 'localhost' in pure local dev). */
  extractTld(): string {
    const host = window.location.hostname;
    const parts = host.split('.');
    if (parts.length >= 3) return parts.slice(1).join('.');
    return host;
  }
}
