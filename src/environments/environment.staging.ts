// src/environments/environment.staging.ts
export const environment = {
  /** Print API responses to the console (local dev only, GL-21). */
  logApiResponses: false,
  production: false,
  /** Main domain the workspaces live under (DEC-32): <name>.dev.elevityhub.com, app.dev.elevityhub.com. */
  appDomain: 'dev.elevityhub.com',
  apiBaseUrl: '/api/v1',
  enableMockApi: false,
};
