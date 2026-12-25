// src/app/core/tenant/resolve-host.ts
//
// Which address are we on? (DEC-32). Pure, so it can be unit-tested.
//   <name>.<appDomain>  → that workspace (e.g. demo.dev.elevityhub.com → "demo")
//   app.<appDomain>     → central sign-in (also www / learn / api, reserved)
//   <appDomain> itself  → "bare": send to app.<appDomain>
//   localhost / an IP   → central (local dev)
// appDomain comes from the build: elevityhub.com, dev.elevityhub.com, localtest.me.
// SW1 single-workspace mode (client copy): the build names one workspace (singleWorkspace);
// then every address, also localhost, is that workspace and there is no central address.
// Duplicated in the admin app by intent (two separate repos).

export type HostKind = { kind: 'tenant'; subdomain: string } | { kind: 'central' } | { kind: 'bare' };

/** Never a workspace in these apps (subset of the API's reserved System names). */
export const CENTRAL_NAMES = new Set(['app', 'www', 'learn', 'api']);

/** SW1: the one workspace's name from the build setting, or null (the normal product). */
export function singleWorkspaceName(value: string | null | undefined): string | null {
  const name = (value || '').trim().toLowerCase();
  return name || null;
}

export function resolveHost(hostname: string, appDomain: string, singleWorkspace?: string | null): HostKind {
  // SW1: one site address serves the one workspace, whatever the host.
  const single = singleWorkspaceName(singleWorkspace);
  if (single) return { kind: 'tenant', subdomain: single };

  const host = (hostname || '').toLowerCase().replace(/\.$/, '');
  const domain = (appDomain || '').toLowerCase().replace(/^\.+|\.+$/g, '');
  if (!host || host === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return { kind: 'central' };

  if (domain) {
    if (host === domain) return { kind: 'bare' };
    if (host.endsWith(`.${domain}`)) {
      const label = host.slice(0, -(domain.length + 1));
      if (label.includes('.') || CENTRAL_NAMES.has(label)) return { kind: 'central' };
      return { kind: 'tenant', subdomain: label };
    }
  }

  // Address outside the configured domain (misconfigured build): old rule, first label.
  const parts = host.split('.');
  if (parts.length >= 3 && !CENTRAL_NAMES.has(parts[0])) return { kind: 'tenant', subdomain: parts[0] };
  return { kind: 'central' };
}

/** The domain links are built on: the configured one, or (outside it) the host minus its first label. */
export function linkDomain(hostname: string, appDomain: string): string {
  const host = (hostname || '').toLowerCase();
  const domain = (appDomain || '').toLowerCase();
  if (domain && (host === domain || host.endsWith(`.${domain}`))) return domain;
  const parts = host.split('.');
  return parts.length >= 3 ? parts.slice(1).join('.') : host;
}
