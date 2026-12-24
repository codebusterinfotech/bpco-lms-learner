# Elevity Hub — Learner UI

> **Current state (2026-12-24):** live on prod. The central entry is `app.elevityhub.com` (common sign-in, workspace picker, Google callback), and each workspace is `<workspace>.elevityhub.com`. DEV deploys from `develop-new`, prod from `main` by "Run workflow". The module status lists below are from the first build and are kept as history. How the product works today: the docs repo `codebusterinfotech/elevityhub-docs` (start at `README.md`; tests in `testing/HOW-TESTS-RUN.md`). The July 2026 `PHASE1-QA-REPORT.md` was removed on 2026-12-24 (in git history).

Angular 21 + PrimeNG learner web app. Served from two origins:

- **Tenant subdomain** — `{tenant}.elevityhub.com` (local: `{tenant}.localtest.me:4201`)
- **Central** — `elevityhub.com` (local: `localhost:4201`)

`TenantContextService` resolves which surface from `window.location.hostname`.

## Develop

```bash
npm install
npm run dev          # ng serve on :4201, proxies /api/v1 → http://localhost:3000
```

Local multi-tenant testing uses `localtest.me` (resolves any host to 127.0.0.1):

- Tenant login: `http://demo.localtest.me:4201/login`
- Central login: `http://localhost:4201/login`

The API must be running on `:3000` (see `../elevity-hub-api`). Requests are
same-origin via the dev proxy; cookies (`elevity_auth` / `elevity_refresh`) are
sent automatically (`withCredentials: true`, see `token.interceptor.ts`).

## Build

```bash
npm run build:prod   # → dist/elevity-hub-learner  (baseHref "/")
```

## PWA

The learner app is an installable PWA (`@angular/service-worker`). Each tenant
subdomain is its own origin, so every tenant gets a separately installable app.

| File | Role |
|------|------|
| `public/manifest.webmanifest` | Install metadata — name, colors, icons |
| `public/icons/` | App icons (`icon.svg` is the editable source) |
| `ngsw-config.json` | What the service worker caches |
| `src/app/core/pwa/` | `PwaService` + `PwaBannerComponent` (update / offline / install) |

The service worker is enabled in the `production`, `staging` and `live` builds
only — `ng serve` sets `serviceWorker: false`, so dev and the Playwright e2e run
are unaffected by caching.

### What is and isn't cached

`ngsw-config.json` has **no `dataGroups`, deliberately**. The API must never be
cached:

- auth is cookie-based, so a cached `/api/v1/*` response would be served to the
  *next* person signing in on a shared device;
- tenants share the code but not the data.

Angular's service worker only serves URLs matched by a configured group, so with
`dataGroups` empty every `/api/v1/*` call goes straight to the network. **Do not
add a `dataGroup` for `/api` without working through those two problems first.**

`navigationUrls` also excludes three same-origin prefixes that are *not* this
SPA, so the SW doesn't answer them with `index.html`:

- `/api/**` — the backend (an OAuth redirect is a top-level navigation)
- `/admin/**` — the separate admin build, which dual-role users are sent to
- `/uploads/**` — media served by the API

Offline therefore means: the app shell and any visited route still render, and
API-backed content shows its normal error state. There is no offline *content* —
downloading lessons for offline study would need a deliberate, per-user cache.

### Updates

A new deploy is picked up by `PwaService`, which shows a "Reload" banner rather
than reloading on its own: a learner may be mid-quiz, and an automatic reload
would discard un-submitted answers. Long-lived tabs re-check every 30 minutes.

This also supersedes most of what `chunk-reload.error-handler.ts` was written
for — the SW serves every asset from one version, so stale-chunk 404s after a
deploy largely stop happening. The handler stays as a backstop for tabs that
loaded before the SW registered.

### Deploying (Nginx, in `elevity-hub-infra`)

`ngsw.json` and `ngsw-worker.js` **must be served with `Cache-Control: no-cache`**.
If a CDN or proxy caches them, browsers keep re-validating against a stale
version manifest and clients never see new deploys:

```nginx
location ~* ^/(ngsw\.json|ngsw-worker\.js|safety-worker\.js|worker-basic\.min\.js)$ {
  add_header Cache-Control "no-cache, no-store, must-revalidate";
}
```

`index.html` should also be `no-cache`; the hashed `*.js` / `*.css` stay
immutable. Installability additionally requires HTTPS, which the tenant
subdomains already have.

## Layout

```
src/app/
  core/
    api/         ApiClient, ApiError, error.interceptor (global 401 → /login)
    auth/        AuthService, auth.models, auth.guard, token.interceptor
    tenant/      TenantContextService (central vs tenant), ThemeService (brand)
    platform/    PlatformService (viewport)
  layout/
    auth-layout/ shared chrome for auth screens
  features/
    home/        authenticated landing (placeholder)
    auth/         ← Module 1 screens land here
  shared/
    components/placeholder/  temporary route stand-in
  styles/design-tokens.scss  warm orange + slate, two-layer brand system
```

## Module 1 status — Auth & Sessions ✅

All seven auth screens are implemented per the mockups (desktop + mobile):

| Route | Screen |
|-------|--------|
| `{tenant}/login` | Tenant login (email/pw + Google + `?error=` banner) |
| `elevityhub.com/login` | Central login |
| `elevityhub.com/workspace-picker` | Workspace picker (multi-tenant) |
| `{tenant}/forgot-password` (+ central) | Forgot password |
| `{tenant}/reset-password?token=…` | Reset password (live rules) |
| `{tenant}/auth/callback?exchange=…` | Auth callback (exchange → cookies) |

Plus `GET /me` on boot, tenant-brand theming, and the global 401 → `/login`
interceptor. Screen components live in `src/app/features/auth/*`; the shared
design system is `src/styles/_auth.scss`.

## Module 2 status — User & Org Management ✅

Three learner screens plus the real authenticated **app shell** (Module 1's home
was a placeholder topbar):

| Route | Screen |
|-------|--------|
| `/profile` | My Profile — edit name + mobile (PATCH diff); read-only email/department/designation/employee-id/roles; dirty-form discard guard |
| `/profile/change-password` | Change Password — live requirements, confirm-match, wrong-current-password inline error, session-revocation success toast |
| `/accept-invite?token=…` | Accept Invite (unauthenticated) — invite preview + set-password → auto-login; 4 token error states; tenant-brand override; already-signed-in guard |

The **app shell** (`src/app/layout/app-shell/`) wraps the authenticated routes:
desktop = 248px cream sidebar (Elevity wordmark + nav + collapse) beside a sticky
topbar (indigo workspace pill · bell · user menu with My Profile / Change Password
/ Sign out); mobile = 52px topbar + a 4-tab bottom nav (Home / Courses / Search /
Profile). Primary CTAs follow `--color-tenant-brand` (orange default; per-tenant
override on authenticated + accept-invite screens). Shared Module 2 styles live in
`src/styles/_module2.scss`; the password checklist, confirm dialog, and
CanDeactivate guard are reusable (`src/app/shared/*`, `src/app/core/guards/*`).

> **Contract note:** the Module 2 packet's `learner-ui-packet` and `backend-packet`
> disagree on the `/me` shape, the change-password response, and several error
> codes. The app **normalizes** `/me` (`core/auth/me-normalize.ts`) to tolerate flat
> or `{ user, tenant }` envelopes and accepts either error-code spelling. Verify the
> real backend's wire shape once the dev API is reachable and drop the unused
> tolerance.

### Dev mock backend

There is no backend in this repo, so a **dev-only** mock (`enableMockApi: true` in
`src/environments/environment.ts`) fulfils all 10 Module 1 endpoints in-browser —
see `src/app/core/api/mock/mock-api.interceptor.ts`. It is excluded from
staging/production builds (`enableMockApi: false`). Run `npm run dev` (or
`ng serve`) and use `*.localtest.me` origins for tenant vs central testing.

Mock test accounts (all password `Test1234`):

| Email | Where | Scenario |
|-------|-------|----------|
| `alice@acme.test` | acme | active instructor+learner, full profile (dept/designation/employee-id/mobile), 1 unread → bell badge |
| `single@acme.test` | acme | central login → single tenant |
| `bob@both.test` | acme + globex | central login → **workspace picker** |
| `locked@acme.test` | acme | locked (failed_logins) → reset CTA |
| `adminlocked@acme.test` | acme | locked (admin_action) → contact admin |
| `off@acme.test` | acme | deactivated |
| `gwen@globex.test` | globex | active learner (blue brand `#3B82F6`) |
| `peter@initech.test` | initech | active learner (purple brand `#7C3AED`) |

The globex/initech accounts (blue/purple brands, distinct from the orange
baseline) back the tenant-theming tests and the brand-flash regression guard —
`login()`/`exchange()` await `/me` so the first authenticated paint is already
tenant-branded (no baseline-orange → tenant flash).

Reset tokens: any value works except `expired`/`invalid` (→ invalid-link state).

Invite tokens (`/accept-invite?token=…`, per origin tenant): any value is a valid
invite preview **except** the fixtures `expired` / `used` / `invalidated` /
`invalid` / `taken`, which render their respective error states. Accepting a valid
invite auto-logs-in and redirects home with a welcome toast.

## End-to-end tests (Playwright)

The full Module 1 auth surface is covered by a Playwright suite in `e2e/`, run
against the in-browser dev mock (no backend needed):

```bash
npm run e2e                 # headless, all projects (desktop + mobile)
npm run e2e:ui              # interactive UI mode
npm run e2e:report          # open the last HTML report
npm run e2e:update-snapshots  # regenerate visual baselines after intended UI changes
```

`playwright.config.ts` boots `ng serve` on `:4301` if it isn't already running
(`reuseExistingServer`), so a cold `npm run e2e` just works. Two projects run:
`chromium-desktop` (all specs) and `chromium-mobile` (Pixel 5, `*.mobile.spec.ts`).

| Spec | Covers |
|------|--------|
| `tenant-login` | render, validation, valid login, invalid creds, both lock types, deactivated, Google anchor + `?error=` banner/cleanup/dismiss, password toggle, links |
| `central-login` | render, validation, single-tenant → callback → shell, multi-tenant → picker |
| `workspace-picker` | card list, select → cross-origin exchange (acme + globex), reload fail-fast, direct-nav guard |
| `forgot-password` | tenant + central pills, validation, anti-enumeration success, try-again |
| `reset-password` | live checklist, mismatch, submit gating, success + auto-redirect, invalid/expired link, central pill |
| `auth-callback` | missing-token guard, tampered-token → central + toast |
| `shell-session` | app shell (sidebar wordmark vs topbar workspace pill), bell badge, user menu (My Profile / Change Password / Sign out), route guards |
| `profile` | prefill, read-only fields + role pills, Save gating, save→toast+topbar sync, no-op, invalid mobile, dirty-form discard guard |
| `change-password` | live requirements, confirm-match, wrong-current-password inline (no /login bounce), success toast + redirect |
| `accept-invite` | valid preview, 4 token error states, missing-token, happy path → auto-login + welcome toast, tenant brand override, already-signed-in guard |
| `shell-session.mobile` / `profile.mobile` / `accept-invite.mobile` | bottom-nav tabs + active state, mobile Sign out, mobile invite fit |
| `tenant-theming` | acme orange vs globex blue applied from `/me`; cross-tenant cookie isolation |
| `responsive.mobile` | key screens fit a phone (no horizontal scroll) + mobile login |
| `visual` | committed screenshot baselines for the static auth screens |

Multi-origin tenant vs central testing uses `*.localtest.me` (resolves to
localhost). Fixtures/selectors live in `e2e/helpers.ts`.
