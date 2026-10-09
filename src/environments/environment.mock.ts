// src/environments/environment.mock.ts — UI tests with the in-browser mock API (npm run e2e).
export const environment = {
  /** Print API responses to the console (local dev only, GL-21). */
  logApiResponses: true,
  production: false,
  apiBaseUrl: '/api/v1',
  enableMockApi: true,
};
