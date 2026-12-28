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
  /**
   * SW1 single-workspace mode (client copy): the one workspace's name, the same as the API's
   * SINGLE_WORKSPACE. Then every address is that workspace and there is no central sign-in,
   * picker or "Switch workspace". null = the normal product (workspace from the address).
   */
  singleWorkspace: null as string | null,
  /**
   * SW4 client branding: the client's name for the screens (next to the logo, in the browser tab, as
   * the phone app name). Its image files come from `brand/bpco/` (see angular.json).
   * null = ElevityHub, the normal product.
   */
  brandName: null as string | null,
  /**
   * SW17 sign-in from the client's own app (client copy). true = this site has no sign-in page: people
   * arrive signed in from the client's app (the API's SSO_API_KEY), and the password pages send them
   * to "/signed-out". false = the normal product.
   */
  ssoOnly: false as boolean,
  /** SW32: true = the profile page only shows the details (client copy); the admin changes them. false = the normal product. */
  profileViewOnly: false as boolean,
  /** SW32: true = no Certificates card on the profile page (client copy). false = the normal product. */
  profileHideCertificates: false as boolean,
  /** SW33: true = no certificate card on the course completion page (client copy). false = the normal product. */
  completionHideCertificate: false as boolean,
  /**
   * SW38 (client copy): the client's name for a person's number (the Employee ID). The profile page then
   * shows it in place of Email and Employee ID. null = the normal product.
   */
  profileNumberLabel: null as string | null,
  /** SW17: the address of the client's app, for the button on the "/signed-out" page. null = no button. */
  ssoLoginUrl: null as string | null,
  apiBaseUrl: '/api/v1',
  enableMockApi: false,
};
