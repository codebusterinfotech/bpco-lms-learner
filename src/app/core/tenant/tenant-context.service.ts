// src/app/core/tenant/tenant-context.service.ts
import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { linkDomain, resolveHost, singleWorkspaceName } from './resolve-host';

/**
 * Which address the learner app is on (DEC-32, see resolve-host.ts):
 *   - workspace: <name>.<appDomain>/login (company sign-in, invite links)
 *   - central:   app.<appDomain> (common sign-in + workspace picker), or localhost
 *   - the bare <appDomain> is sent to app.<appDomain>
 * Components branch on isCentral / isTenant. Cross-origin links use
 * buildTenantUrl() / buildCentralUrl().
 * SW1 single-workspace mode: every address is the one workspace (never central), and
 * both link builders stay on this address.
 */
@Injectable({ providedIn: 'root' })
export class TenantContextService {
  private readonly _subdomain: string | null;
  private readonly domain: string;
  private readonly single = singleWorkspaceName(environment.singleWorkspace) !== null;

  constructor() {
    const host = window.location.hostname;
    const where = resolveHost(host, environment.appDomain, environment.singleWorkspace);
    this.domain = linkDomain(host, environment.appDomain);
    this._subdomain = where.kind === 'tenant' ? where.subdomain : null;
    if (where.kind === 'bare') {
      // dev.elevityhub.com / elevityhub.com is not a sign-in address: go to app.<domain>.
      window.location.replace(this.buildCentralUrl(window.location.pathname + window.location.search));
    }
  }

  get subdomain(): string | null {
    return this._subdomain;
  }

  get isCentral(): boolean {
    return this._subdomain === null;
  }

  get isTenant(): boolean {
    return this._subdomain !== null;
  }

  /** SW1: one workspace on one site address: no central sign-in, picker or "Switch workspace". */
  get isSingleWorkspace(): boolean {
    return this.single;
  }

  /** Absolute URL on a workspace address, e.g. https://acme.elevityhub.com/auth/callback?... */
  buildTenantUrl(subdomain: string, path: string): string {
    if (this.single) return `${window.location.origin}${path}`;
    return `${window.location.protocol}//${subdomain}.${this.domain}${this.port()}${path}`;
  }

  /** Absolute URL on the central sign-in, e.g. https://app.elevityhub.com/login (localhost stays localhost). */
  buildCentralUrl(path: string): string {
    if (this.single) return `${window.location.origin}${path}`;
    const host = this.domain === 'localhost' ? 'localhost' : `app.${this.domain}`;
    return `${window.location.protocol}//${host}${this.port()}${path}`;
  }

  /** The domain workspaces live under, e.g. 'elevityhub.com', 'dev.elevityhub.com', 'localtest.me'. */
  extractTld(): string {
    return this.domain;
  }

  private port(): string {
    return window.location.port ? `:${window.location.port}` : '';
  }
}
