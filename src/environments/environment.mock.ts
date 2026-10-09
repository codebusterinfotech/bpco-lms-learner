// src/environments/environment.mock.ts — UI tests with the in-browser mock API (npm run e2e).
export const environment = {
  /** Print API responses to the console (local dev only, GL-21). */
  logApiResponses: true,
  production: false,
  /** Main domain the workspaces live under (DEC-32): <name>.localtest.me, app.localtest.me. */
  appDomain: 'localtest.me',
  apiBaseUrl: '/api/v1',
  enableMockApi: true,
};
