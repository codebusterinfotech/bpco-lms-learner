// src/environments/environment.single.ts: local dev as the one workspace (SW1, `npm run dev`).
// Open http://localhost:4201/login; the API needs SINGLE_WORKSPACE=bpco in its .env.
export const environment = {
  /** Print API responses to the console (local dev only, GL-21). */
  logApiResponses: true,
  production: false,
  /** Main domain the workspaces live under (DEC-32): <name>.localtest.me, app.localtest.me. */
  appDomain: 'localtest.me',
  /**
   * SW1 single-workspace mode (client copy): the one workspace's name, the same as the API's
   * SINGLE_WORKSPACE. Then every address is that workspace and there is no central sign-in,
   * picker or "Switch workspace". null = the normal product (workspace from the address).
   */
  singleWorkspace: 'bpco' as string | null,
  /**
   * SW4 client branding: the client's name for the screens (next to the logo, in the browser tab, as
   * the phone app name). Its image files come from `brand/bpco/` (see angular.json).
   * null = ElevityHub, the normal product.
   */
  brandName: 'BPCO' as string | null,
  /**
   * SW17 sign-in from the client's own app (client copy). true = this site has no sign-in page: people
   * arrive signed in from the client's app (the API's SSO_API_KEY), and the password pages send them
   * to "/signed-out". false = the normal product.
   */
  ssoOnly: true as boolean,
  /** SW32: true = the profile page only shows the details (client copy); the admin changes them. false = the normal product. */
  profileViewOnly: true as boolean,
  /** SW32: true = no Certificates card on the profile page (client copy). false = the normal product. */
  profileHideCertificates: true as boolean,
  /** SW33: true = no certificate card on the course completion page (client copy). false = the normal product. */
  completionHideCertificate: true as boolean,
  /**
   * SW38 (client copy): the client's name for a person's number (the Employee ID). The profile page then
   * shows it in place of Email and Employee ID. null = the normal product.
   */
  profileNumberLabel: 'Karyakar number' as string | null,
  /** SW17: the address of the client's app, for the button on the "/signed-out" page. null = no button. */
  ssoLoginUrl: null as string | null,
  apiBaseUrl: '/api/v1',
  enableMockApi: false, // toggle for Phase 0 before backend exists
};
