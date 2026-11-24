import { test, expect } from '@playwright/test';
import { TENANT, ACCOUNTS, loginTenant } from './helpers';

/**
 * Module 6 — Certificates learner UI, driven against the in-browser mock.
 * loginTenant() lands on the "My Learning" library; same-origin navigations keep
 * the session. The mock seeds 6 certificates (3 active / 1 expiring / 1 expired /
 * 1 revoked); completing a course issues an Active cert. Deterministic cert ids:
 *   - CERT-ACME-2026-000142  Data Privacy and DPDPA           (active)
 *   - CERT-ACME-2025-000098  Workplace Safety Standards       (expired)
 *   - CERT-ACME-2025-000054  Financial Compliance and Reporting (revoked)
 */

const cert = (id: string) => `${TENANT}/profile/certificates/${id}`;
const ID = {
  active: 'CERT-ACME-2026-000142',
  expired: 'CERT-ACME-2025-000098',
  revoked: 'CERT-ACME-2025-000054',
} as const;

test.describe('M6 · Certificate library', () => {
  test('renders the counts pills, status badges, and cards that link to detail', async ({ page }) => {
    await loginTenant(page, ACCOUNTS.alice);
    await page.goto(`${TENANT}/profile/certificates`);

    await expect(page.getByRole('heading', { name: 'Certificates', level: 1 })).toBeVisible();

    // counts_by_status pills (Active always; the others only when count > 0).
    await expect(page.getByRole('button', { name: /Active/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Expiring soon/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Expired/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Revoked/ })).toBeVisible();

    // A representative card of each status, with its badge copy. Cards render the
    // status badge in both a desktop + a mobile row (one hidden by CSS), so scope
    // the expiring-badge check to the visible pill.
    await expect(page.getByRole('link', { name: /Data Privacy and DPDPA/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Anti-harassment at Work/ })).toBeVisible();
    await expect(page.locator('.pill[data-status="expiring_soon"]:visible').first()).toContainText(
      /Expiring in \d+ days/,
    );
    await expect(page.getByRole('link', { name: /Financial Compliance and Reporting/ })).toBeVisible();

    // Cards deep-link to the detail route.
    await expect(page.getByRole('link', { name: /Data Privacy and DPDPA/ })).toHaveAttribute(
      'href',
      new RegExp(`/profile/certificates/${ID.active}$`),
    );
  });

  test('the legacy /certificates path redirects to the Profile sub-page', async ({ page }) => {
    await loginTenant(page);
    await page.goto(`${TENANT}/certificates`);
    await expect(page).toHaveURL(`${TENANT}/profile/certificates`);
    await expect(page.getByRole('heading', { name: 'Certificates', level: 1 })).toBeVisible();
  });

  test('a status pill filters the list and can be cleared', async ({ page }) => {
    await loginTenant(page);
    await page.goto(`${TENANT}/profile/certificates`);

    await page.getByRole('button', { name: /Expired/ }).click();
    await expect(page.getByText(/Showing.*expired/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /Workplace Safety Standards/ })).toBeVisible();
    // The active/expiring cards drop out of the filtered view.
    await expect(page.getByRole('link', { name: /Data Privacy and DPDPA/ })).toHaveCount(0);

    await page.getByRole('button', { name: /Clear filter/ }).click();
    await expect(page.getByRole('link', { name: /Data Privacy and DPDPA/ })).toBeVisible();
  });
});

test.describe('M6 · Certificate detail', () => {
  test('active cert shows the API-drawn certificate image + metadata and Download opens it (OP114)', async ({
    page,
    context,
  }) => {
    await loginTenant(page);
    await page.goto(cert(ID.active));

    // OP114: the preview is the image the API draws (one design for preview, PDF and
    // verify page); mock mode shows a fixed image drawn by that same API layout.
    const img = page.getByTestId('cert-preview').getByRole('img', { name: 'Certificate for Alice Learner' });
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByText('Awarded to Alice Learner', { exact: true })).toBeVisible();
    // The deterministic cert id shows in the metadata panel.
    await expect(page.getByText(ID.active).first()).toBeVisible();

    const download = page.getByRole('button', { name: 'Download PDF' });
    await expect(download).toBeEnabled();

    // Mock download opens the certificate image in a new tab (live opens the API PDF).
    const [popup] = await Promise.all([context.waitForEvent('page'), download.click()]);
    await expect(popup).toHaveURL(/mock\/certificate-preview\.png$/);
    await popup.close();
  });

  test('revoked cert disables Download with an explanatory note', async ({ page }) => {
    await loginTenant(page);
    await page.goto(cert(ID.revoked));

    await expect(page.getByText('Revoked').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download PDF' })).toBeDisabled();
    await expect(page.getByText(/Revoked certificates can.?t be downloaded/i)).toBeVisible();
    // OP114: no certificate image for a revoked certificate, a plain note instead.
    await expect(page.getByTestId('cert-preview')).toHaveAttribute('data-state', 'revoked');
    await expect(page.getByText('This certificate has been revoked')).toBeVisible();
    await expect(page.getByTestId('cert-preview').getByRole('img')).toHaveCount(0);
  });
});

test.describe('M6 · Completion certificate activation', () => {
  test('a completed course shows the ready card and Download opens the issued cert', async ({
    page,
    context,
  }) => {
    await loginTenant(page);
    // enr-cyber ("Cybersecurity Essentials") is the completed enrolment.
    await page.goto(`${TENANT}/courses/enr-cyber/complete`);

    await expect(page.getByText('Your certificate is ready')).toBeVisible();

    // The button flips from "Preparing" to an enabled "Download PDF" once the
    // issued cert resolves (single fetch stands in for the SSE/poll).
    const download = page.getByRole('button', { name: 'Download PDF' });
    await expect(download).toBeEnabled();

    const [popup] = await Promise.all([context.waitForEvent('page'), download.click()]);
    await expect(popup).toHaveURL(/mock\/certificate-preview\.png$/);
    await popup.close();

    // "View all certificates" routes to the library.
    await page.getByRole('link', { name: /View all certificates/ }).click();
    await expect(page).toHaveURL(`${TENANT}/profile/certificates`);
  });
});
