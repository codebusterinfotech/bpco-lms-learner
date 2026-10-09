// src/environments/environment.live.ts — live-proxy dev against the demo backend.
// The mock interceptor is OFF, so HTTP calls hit the real /api/v1 which the dev
// server proxies to https://demo.dev.elevityhub.com with an injected session
// cookie (see proxy.conf.live.js). Run via `npm run start:live` with a valid
// ELEVITY_SESSION env var. Used to spot-check the UI against real backend shapes.
export const environment = {
  /** Print API responses to the console (local dev only, GL-21). */
  logApiResponses: false,
  production: false,
  /** Main domain the workspaces live under (DEC-32): <name>.localtest.me, app.localtest.me. */
  appDomain: 'localtest.me',
  apiBaseUrl: '/api/v1',
  enableMockApi: false,
};
