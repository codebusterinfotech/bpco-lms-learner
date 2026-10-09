// src/environments/environment.prod.ts
export const environment = {
  /** Print API responses to the console (local dev only, GL-21). */
  logApiResponses: false,
  production: true,
  /** Main domain the workspaces live under (DEC-32): <name>.elevityhub.com, app.elevityhub.com. */
  appDomain: 'elevityhub.com',
  apiBaseUrl: '/api/v1',
  enableMockApi: false,
};
