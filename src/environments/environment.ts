// src/environments/environment.ts — local dev (default)
export const environment = {
  /** Print API responses to the console (local dev only, GL-21). */
  logApiResponses: true,
  production: false,
  apiBaseUrl: '/api/v1',
  enableMockApi: false, // toggle for Phase 0 before backend exists
};
