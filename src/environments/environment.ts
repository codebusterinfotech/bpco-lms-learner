// src/environments/environment.ts — local dev (default)
export const environment = {
  /** Print API responses to the console (local dev only, GL-21). */
  logApiResponses: true,
  production: false,
  /** Main domain the workspaces live under (DEC-32): <name>.localtest.me, app.localtest.me. */
  appDomain: 'localtest.me',
  apiBaseUrl: '/api/v1',
  enableMockApi: false, // toggle for Phase 0 before backend exists
};
