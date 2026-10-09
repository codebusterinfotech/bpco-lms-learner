// e2e-real/fixtures.ts
//
// Test data written by elevity-hub-api `npm run e2e:seed`, plus helpers that
// talk to the real API the same way the browser does (through the dev-server
// proxy, Host = <tenant>.localtest.me).
import { APIRequestContext, request } from '@playwright/test';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { generate } from 'otplib';

export interface E2eFixtures {
  tenant: string;
  other: string;
  users: Record<'admin' | 'plain' | 'twofa' | 'otherAdmin' | 'newbie', { email: string; password: string }>;
  invites: { existing: string; fresh: string };
}

export const fx: E2eFixtures = JSON.parse(
  readFileSync(resolve(process.env['E2E_FIXTURES'] ?? './e2e-fixtures.json'), 'utf-8'),
);

const PORT = Number(process.env['E2E_PORT'] ?? 4201);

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
  const setup = await (await api.post('/api/v1/auth/2fa/setup')).json();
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
