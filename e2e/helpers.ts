import { type Page, expect } from '@playwright/test';

/**
 * Shared fixtures for the Module 1 e2e suite.
 *
 * The app runs from two origins, both resolved to localhost via `*.localtest.me`:
 *   - TENANT  — a tenant subdomain (acme, brand #EA580C)
 *   - GLOBEX  — a second tenant (blue #3B82F6), used for cross-tenant isolation
 *   - CENTRAL — app.elevityhub.com equivalent (DEC-32)
 *
 * All flows are backed by the in-browser dev mock (`enableMockApi: true`), so the
 * accounts / tokens below are the mock's fixtures — see
 * src/app/core/api/mock/mock-api.interceptor.ts.
 */

const PORT = process.env['E2E_PORT'] ?? '4301';

// Central sign-in = app.<domain> (DEC-32); the bare domain redirects there.
export const CENTRAL = `http://app.localtest.me:${PORT}`;
export const TENANT = `http://acme.localtest.me:${PORT}`;
export const GLOBEX = `http://globex.localtest.me:${PORT}`;
/** A third tenant with a vivid purple brand — maximal contrast vs the orange baseline. */
export const INITECH = `http://initech.localtest.me:${PORT}`;

/** Mock test accounts — all share the password below. */
export const PASSWORD = 'Test1234';
export const ACCOUNTS = {
  /** Active acme learner with 1 unread notification (drives the bell badge). */
  alice: { email: 'alice@acme.test', password: PASSWORD },
  /** Central login → resolves to a single tenant (no picker). */
  single: { email: 'single@acme.test', password: PASSWORD },
  /** Central login → belongs to acme + globex (drives the workspace picker). */
  bob: { email: 'bob@both.test', password: PASSWORD },
  /** Locked via too many failed logins → temporary, offers a reset CTA. */
  locked: { email: 'locked@acme.test', password: PASSWORD },
  /** Locked by an admin → contact-admin, no reset CTA. */
  adminLocked: { email: 'adminlocked@acme.test', password: PASSWORD },
  /** Deactivated account. */
  off: { email: 'off@acme.test', password: PASSWORD },
  /** Learner on the purple Initech tenant (brand-flash regression fixture). */
  peter: { email: 'peter@initech.test', password: PASSWORD },
} as const;

export const WRONG_PASSWORD = 'definitely-wrong-9';

// --- Common locators --------------------------------------------------------
export const emailInput = (page: Page) => page.locator('input#email');
export const passwordInput = (page: Page) => page.locator('input#password');
export const signInButton = (page: Page) =>
  page.getByRole('button', { name: 'Sign in', exact: true });

/** Fill + submit the email/password login form on whichever origin is loaded. */
export async function fillAndSubmitLogin(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  await emailInput(page).fill(email);
  await passwordInput(page).fill(password);
  await signInButton(page).click();
}

/** The library home greeting heading ("Good morning/afternoon/evening, <name>"). */
export const libraryGreeting = /Good (morning|afternoon|evening)/;

/**
 * Assert the authenticated learner home (the Module 4 "My Learning" library) is
 * showing. The greeting `<h1>` is the stable signed-in signal across users.
 */
export async function expectLibraryHome(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: libraryGreeting })).toBeVisible();
}

/** Full happy-path tenant login → lands on the authenticated library home. */
export async function loginTenant(
  page: Page,
  acct: { email: string; password: string } = ACCOUNTS.alice,
): Promise<void> {
  await page.goto(`${TENANT}/login`);
  await fillAndSubmitLogin(page, acct.email, acct.password);
  await expect(page).toHaveURL(`${TENANT}/`);
  await expectLibraryHome(page);
}

/**
 * Assert the authenticated learner shell is showing. Module 4 replaced the
 * placeholder "You're signed in" home with the "My Learning" library, whose
 * greeting heading is the stable signed-in signal. The `email` arg is kept for
 * back-compat — the library does not surface the email inline.
 */
export async function expectSignedIn(page: Page, _email?: string): Promise<void> {
  await expectLibraryHome(page);
}

// --- Module 2 shell / profile helpers --------------------------------------
/** PrimeNG toast summary line — used to assert transient success/info messages. */
export const toastSummary = (page: Page) => page.locator('.p-toast-summary');

/** Open the desktop topbar account menu (the `.user-pill` dropdown). */
export async function openAccountMenu(page: Page): Promise<void> {
  await page.locator('.user-pill').click();
  await expect(page.getByRole('menu')).toBeVisible();
}

/** Navigate to My Profile via the topbar account menu (SPA nav, no reload). */
export async function gotoProfile(page: Page): Promise<void> {
  await openAccountMenu(page);
  await page.getByRole('menuitem', { name: 'My Profile' }).click();
  await expect(page).toHaveURL(`${TENANT}/profile`);
}

/** Navigate to Change Password via the topbar account menu. */
export async function gotoChangePassword(page: Page): Promise<void> {
  await openAccountMenu(page);
  await page.getByRole('menuitem', { name: 'Change Password' }).click();
  await expect(page).toHaveURL(`${TENANT}/profile/change-password`);
}
