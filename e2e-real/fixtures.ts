// e2e-real/fixtures.ts
//
// Test data written by elevity-hub-api `npm run e2e:seed`, plus helpers that
// talk to the real API the same way the browser does (through the dev-server
// proxy, Host = <tenant>.localtest.me).
import { APIRequestContext, request } from '@playwright/test';
import { createHash, createHmac, randomUUID } from 'crypto';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { generate } from 'otplib';

export interface E2eFixtures {
  tenant: string;
  other: string;
  users: Record<'admin' | 'plain' | 'twofa' | 'otherAdmin' | 'newbie' | 'multi' | 'multiAdmin', { email: string; password: string }>;
  invites: { existing: string; fresh: string; admin: string };
}

export const fx: E2eFixtures = JSON.parse(
  readFileSync(resolve(process.env['E2E_FIXTURES'] ?? './e2e-fixtures.json'), 'utf-8'),
);

const PORT = Number(process.env['E2E_PORT'] ?? 4201);

/**
 * LF82: a course needs a category. Id of the seeded "Test category" (e2e-seed), else any category,
 * else one made now (admins only).
 */
export async function testCategoryId(api: APIRequestContext): Promise<string> {
  const list = await api.get('/api/v1/admin/categories');
  if (!list.ok()) throw new Error(`categories failed: ${list.status()} ${await list.text()}`);
  const items = (await list.json()).items as Array<{ id: string; name: string }>;
  const found = items.find((c) => c.name === 'Test category') ?? items[0];
  if (found) return found.id;
  const made = await api.post('/api/v1/admin/categories', { data: { name: 'Test category' } });
  if (!made.ok()) throw new Error(`category create failed: ${made.status()} ${await made.text()}`);
  return (await made.json()).id;
}

/** Origin of a workspace on the dev server, e.g. http://e2eco.localtest.me:4201 */
export const origin = (tenant = fx.tenant) => `http://${tenant}.localtest.me:${PORT}`;

/** A fresh API client (own cookie jar) on a workspace origin. */
export async function apiClient(tenant = fx.tenant): Promise<APIRequestContext> {
  return request.newContext({ baseURL: origin(tenant), extraHTTPHeaders: { 'X-Client-Platform': 'web' } });
}

/** Turns 2FA on for a user through the real API. Returns the seed and backup codes. */
export async function enrolTwoFactor(email: string, password: string): Promise<{ secret: string; recoveryCodes: string[] }> {
  const api = await apiClient();
  const login = await api.post('/api/v1/auth/login', { data: { email, password } });
  if (!login.ok()) throw new Error(`login failed: ${login.status()} ${await login.text()}`);
  const setup = await (await api.post('/api/v1/auth/2fa/setup', { data: { password } })).json(); // SEC54: needs the password
  const enable = await api.post('/api/v1/auth/2fa/enable', { data: { code: await generate({ secret: setup.secret }) } });
  if (!enable.ok()) throw new Error(`enable failed: ${enable.status()} ${await enable.text()}`);
  const { recoveryCodes } = await enable.json();
  await api.dispose();
  return { secret: setup.secret, recoveryCodes };
}

/** Password step only (no browser): returns the 2FA challenge token for a 2FA user. */
export async function challengeFor(email: string, password: string): Promise<string> {
  const api = await apiClient();
  const res = await (await api.post('/api/v1/auth/login', { data: { email, password } })).json();
  await api.dispose();
  if (!res.twoFactorRequired) throw new Error('expected a 2FA challenge');
  return res.challengeToken as string;
}

/**
 * Test-only key for the signed internal API ("keyId:secret"). The test API is
 * started with the same value in INTERNAL_KEYS_FROM_MARKETING (CI: workflow env).
 */
const INTERNAL_KEY = process.env['E2E_INTERNAL_KEY'] ?? 'mk-e2e-ui:e2e-ui-internal-secret-0123456789abcdef';

/**
 * A signed POST to /api/v1/internal/*, the way the marketing API makes it
 * (BP-2.1; same scheme as elevity-hub-api src/common/internal-signing.ts).
 */
async function postInternal(path: string, body: object): Promise<void> {
  const [keyId, secret] = [INTERNAL_KEY.slice(0, INTERNAL_KEY.indexOf(':')), INTERNAL_KEY.slice(INTERNAL_KEY.indexOf(':') + 1)];
  const raw = JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const requestId = randomUUID();
  const canonical = ['POST', path, timestamp, requestId, createHash('sha256').update(raw).digest('hex')].join('\n');
  const api = await request.newContext({ baseURL: `http://localhost:${PORT}` });
  const res = await api.post(path, {
    data: raw,
    headers: {
      'Content-Type': 'application/json',
      'x-elevity-key-id': keyId,
      'x-elevity-timestamp': timestamp,
      'x-elevity-request-id': requestId,
      'x-elevity-signature': createHmac('sha256', secret).update(canonical).digest('hex'),
    },
  });
  if (!res.ok()) throw new Error(`${path} failed: ${res.status()} ${await res.text()}`);
  await api.dispose();
}

/** Workspace id, read from /me as that workspace's admin (works even while paused). */
export async function workspaceId(tenant: string, adminEmail: string, adminPassword: string): Promise<string> {
  const api = await apiClient(tenant);
  await api.post('/api/v1/auth/login', { data: { email: adminEmail, password: adminPassword } });
  const me = await (await api.get('/api/v1/me')).json();
  await api.dispose();
  return (me.tenant?.id ?? me.tenantId) as string;
}

/** Pause / suspend / reactivate a workspace through the signed internal API (BP-1.7, BP-2.2). */
export async function setWorkspaceStatus(id: string, body: { status: string; reason?: string; endsAt?: string }): Promise<void> {
  await postInternal(`/api/v1/internal/workspaces/${id}/status`, body);
}

/**
 * A small valid PDF with `pages` blank pages, built in code (offsets computed, so pdf.js
 * needs no repair). The same as the admin repo's makePdf; specs never read a file on disk.
 */
export function makePdf(pages = 1): Buffer {
  const objs: string[] = [];
  const kids = Array.from({ length: pages }, (_, i) => `${3 + i} 0 R`).join(' ');
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`);
  for (let i = 0; i < pages; i++) objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>');
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
