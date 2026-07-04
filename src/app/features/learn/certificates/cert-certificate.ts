// src/app/features/learn/certificates/cert-certificate.ts
// -----------------------------------------------------------------------------
// Pure (Angular-free) certificate renderer. ONE source of truth for the printed
// "Certificate of Completion" artwork (mockup 04 .cert-preview): the same markup
// is bound via [innerHTML] in <app-cert-render> AND written into the standalone
// print tab from openCertificate(). All styling is inline style="" attributes so
// it renders identically in both contexts with no shared stylesheet.
//
// openCertificate() is the mock "Download PDF" — the real backend 302s to a Bunny
// signed PDF; here we open a printable A4-landscape tab the learner can Save-as-PDF.
// -----------------------------------------------------------------------------
import { format } from 'date-fns';

export interface CertData {
  courseTitle: string;
  learnerName: string;
  issuedAt: string;
  certIdText: string;
  signatoryName: string | null;
  signatoryTitle: string | null;
  tenantName: string;
  brandColor: string;
}

/** Elevity default brand (matches --brand's fallback in styles/learn/_shell.scss)
 *  used only when the caller couldn't resolve a tenant colour. */
const DEFAULT_BRAND = '#EA580C';

/**
 * Resolve the concrete brand hex for the printed certificate. Callers pass an
 * empty brandColor on non-orange tenants, so an empty explicit value must fall
 * back to the live tenant brand (the --brand CSS var on <html>, which the
 * on-screen preview also reads) before the Elevity default — otherwise the
 * printed cert disagrees with the on-screen preview. SSR-guarded.
 */
function resolveBrand(explicit: string): string {
  const trimmed = explicit.trim();
  if (trimmed) return trimmed;
  if (typeof document !== 'undefined') {
    const fromVar = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim();
    if (fromVar) return fromVar;
  }
  return DEFAULT_BRAND;
}

/** Escape user-supplied text before interpolating into the HTML string. */
function esc(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
}

/** "3 Jul 2026" — empty string when the ISO date is missing/invalid. */
function formatIssued(iso: string): string {
  const dt = new Date(iso);
  return Number.isNaN(dt.getTime()) ? '' : format(dt, 'd MMM yyyy');
}

/**
 * 9x9 decorative QR grid. DETERMINISTIC — derived purely from the cert id char
 * codes (no Math.random) so the same certificate always renders the same code:
 * cell i is filled when (charCode(i) + i) % 3 === 0.
 */
function qrCells(certIdText: string, filledColor: string): string {
  const len = certIdText.length || 1;
  let cells = '';
  for (let i = 0; i < 81; i++) {
    const filled = (certIdText.charCodeAt(i % len) + i) % 3 === 0;
    cells += `<span style="background:${filled ? filledColor : 'transparent'};border-radius:1px;"></span>`;
  }
  return cells;
}

/**
 * The white certificate card markup (no outer backdrop). ALL styling is inline so
 * it survives Angular sanitisation ([innerHTML]) and a bare print document alike.
 * Fills its container (width/height 100%), so the caller sizes it via a
 * backdrop/sheet with the A4-landscape aspect ratio.
 */
export function certificateInnerHtml(d: CertData): string {
  const brand = resolveBrand(d.brandColor);
  const tenant = esc(d.tenantName);
  const letter = esc((d.tenantName.trim()[0] ?? '•').toUpperCase());
  const learner = esc(d.learnerName);
  const course = esc(d.courseTitle);
  const certId = esc(d.certIdText);
  const issued = formatIssued(d.issuedAt);
  const sigName = d.signatoryName ? esc(d.signatoryName) : '';
  const sigTitle = d.signatoryTitle ? esc(d.signatoryTitle) : '';

  const signatory = sigName
    ? `<div style="text-align:center;min-width:150px;">
        <div style="font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:15px;color:#0f172a;line-height:1;padding-bottom:6px;">${sigName}</div>
        <div style="border-top:1px solid #94a3b8;padding-top:5px;font-size:9px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#94a3b8;">${sigTitle || 'Authorised signatory'}</div>
      </div>`
    : '';

  return `
<div style="box-sizing:border-box;width:100%;height:100%;background:#ffffff;border:2px solid ${brand};border-radius:8px;padding:26px 30px;display:flex;flex-direction:column;font-family:'Helvetica Neue',Arial,sans-serif;color:#0f172a;">
  <div style="display:flex;align-items:center;justify-content:space-between;">
    <div style="width:42px;height:42px;border-radius:8px;background:${brand};color:#ffffff;display:flex;align-items:center;justify-content:center;font-family:Georgia,serif;font-size:20px;font-weight:700;">${letter}</div>
    <div style="font-size:10px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#64748b;">${tenant}</div>
  </div>

  <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8px 0;">
    <div style="font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:700;color:${brand};letter-spacing:0.01em;">Certificate of Completion</div>
    <div style="width:56px;height:2px;background:${brand};margin:12px 0 20px;"></div>
    <div style="font-size:10px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#94a3b8;">Awarded to</div>
    <div style="font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:700;color:#0f172a;margin:5px 0 14px;">${learner}</div>
    <div style="font-size:12px;color:#64748b;">for completing</div>
    <div style="font-size:15px;font-weight:700;color:#0f172a;margin-top:4px;max-width:88%;line-height:1.35;">${course}</div>
  </div>

  <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:20px;">
    <div style="text-align:left;">
      <div style="font-size:9px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#94a3b8;">Issued</div>
      <div style="font-size:13px;font-weight:600;color:#0f172a;margin-top:2px;">${issued}</div>
    </div>
    ${signatory}
    <div style="box-sizing:border-box;display:grid;grid-template-columns:repeat(9,1fr);grid-template-rows:repeat(9,1fr);gap:1px;width:56px;height:56px;padding:3px;background:#ffffff;border:1px solid #e2e8f0;border-radius:4px;">${qrCells(d.certIdText, '#0f172a')}</div>
  </div>

  <div style="margin-top:16px;border-top:1px solid #e2e8f0;padding-top:9px;font-family:'JetBrains Mono',ui-monospace,'SFMono-Regular',Menlo,monospace;font-size:10px;letter-spacing:0.08em;color:#64748b;text-align:center;">${certId}</div>
</div>`.trim();
}

/**
 * Mock "Download PDF": builds a self-contained A4-landscape document (slate-800
 * backdrop + centred certificate + a print button) as a Blob and opens it in a
 * new tab. SSR-guarded. The real backend 302s to a signed Bunny PDF instead.
 */
export function openCertificate(d: CertData): void {
  if (typeof window === 'undefined') return;

  // Resolve the concrete brand hex once, here in the opener context — the new
  // blank tab's document has no --brand CSS var, so the colour must be baked
  // into the markup string rather than resolved inside the printable document.
  const brand = resolveBrand(d.brandColor);
  const inner = certificateInnerHtml(d);
  const title = esc(d.certIdText || 'Certificate');

  const doc = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} — Certificate</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { min-height: 100vh; background: #1e293b; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 32px; font-family: 'Helvetica Neue', Arial, sans-serif; }
  .toolbar { margin-bottom: 20px; }
  .print-btn { appearance: none; border: 0; cursor: pointer; padding: 11px 22px; border-radius: 9px; background: ${brand}; color: #fff; font-size: 14px; font-weight: 700; box-shadow: 0 8px 20px rgba(15, 23, 42, 0.35); }
  .sheet { width: 960px; max-width: 100%; aspect-ratio: 297 / 210; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45); }
  @media print {
    body { background: #fff; padding: 0; }
    .toolbar { display: none; }
    .sheet { width: 100%; max-width: none; box-shadow: none; }
  }
</style>
</head>
<body>
  <div class="toolbar"><button class="print-btn" onclick="window.print()">Print / Save as PDF</button></div>
  <div class="sheet">${inner}</div>
</body>
</html>`;

  const url = URL.createObjectURL(new Blob([doc], { type: 'text/html' }));
  window.open(url, '_blank');
  // Release the object URL once the new tab has had time to load it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
