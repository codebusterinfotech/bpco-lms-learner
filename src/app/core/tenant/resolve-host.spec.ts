// Unit tests: reading the workspace from the address (DEC-32).
import { linkDomain, resolveHost } from './resolve-host';

describe('resolveHost', () => {
  it('production: workspace, central, bare', () => {
    expect(resolveHost('acme.elevityhub.com', 'elevityhub.com')).toEqual({ kind: 'tenant', subdomain: 'acme' });
    expect(resolveHost('app.elevityhub.com', 'elevityhub.com')).toEqual({ kind: 'central' });
    expect(resolveHost('learn.elevityhub.com', 'elevityhub.com')).toEqual({ kind: 'central' });
    expect(resolveHost('elevityhub.com', 'elevityhub.com')).toEqual({ kind: 'bare' });
  });

  it('DEV (three-part domain): dev.elevityhub.com is the bare domain, not a workspace called "dev"', () => {
    expect(resolveHost('dev.elevityhub.com', 'dev.elevityhub.com')).toEqual({ kind: 'bare' });
    expect(resolveHost('demo.dev.elevityhub.com', 'dev.elevityhub.com')).toEqual({ kind: 'tenant', subdomain: 'demo' });
    expect(resolveHost('app.dev.elevityhub.com', 'dev.elevityhub.com')).toEqual({ kind: 'central' });
  });

  it('local dev', () => {
    expect(resolveHost('localhost', 'localtest.me')).toEqual({ kind: 'central' });
    expect(resolveHost('127.0.0.1', 'localtest.me')).toEqual({ kind: 'central' });
    expect(resolveHost('e2eco.localtest.me', 'localtest.me')).toEqual({ kind: 'tenant', subdomain: 'e2eco' });
    expect(resolveHost('app.localtest.me', 'localtest.me')).toEqual({ kind: 'central' });
  });

  it('deeper names are never a workspace; an address outside the domain falls back to the first label', () => {
    expect(resolveHost('a.b.elevityhub.com', 'elevityhub.com')).toEqual({ kind: 'central' });
    expect(resolveHost('acme.example.org', 'elevityhub.com')).toEqual({ kind: 'tenant', subdomain: 'acme' });
  });

  it('links are built on the configured domain', () => {
    expect(linkDomain('demo.dev.elevityhub.com', 'dev.elevityhub.com')).toBe('dev.elevityhub.com');
    expect(linkDomain('dev.elevityhub.com', 'dev.elevityhub.com')).toBe('dev.elevityhub.com');
    expect(linkDomain('localhost', 'localtest.me')).toBe('localhost');
  });
});

describe('SW1 single-workspace mode (resolveHost)', () => {
  it('SW-F01 SW1: any address is the one workspace: the site, a bare domain, localhost, an IP, app.', () => {
    for (const host of ['learn.bpco.example', 'bpco.example', 'localhost', '127.0.0.1', 'app.elevityhub.com', 'elevityhub.com']) {
      expect(resolveHost(host, 'elevityhub.com', 'bpco')).toEqual({ kind: 'tenant', subdomain: 'bpco' });
    }
  });

  it('SW-F02 SW1: the workspace name is trimmed and in lower case', () => {
    expect(resolveHost('localhost', 'localtest.me', '  BPCO ')).toEqual({ kind: 'tenant', subdomain: 'bpco' });
  });

  it('SW-F03 SW1: an empty or missing name is the normal product (workspace from the address)', () => {
    expect(resolveHost('app.elevityhub.com', 'elevityhub.com', null)).toEqual({ kind: 'central' });
    expect(resolveHost('acme.elevityhub.com', 'elevityhub.com', '')).toEqual({ kind: 'tenant', subdomain: 'acme' });
    expect(resolveHost('elevityhub.com', 'elevityhub.com', '   ')).toEqual({ kind: 'bare' });
  });
});
