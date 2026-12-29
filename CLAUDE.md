# CLAUDE.md: bpco-lms-learner (LMS learner app)

Loaded automatically for AI agents working in this repo. Written 2026-12-25 from the code on `main`.

## What this repo is

The Angular 21 PWA of the ElevityHub LMS for learners (PrimeNG 21, service worker). Served at `app.elevityhub.com` (common sign-in, workspace picker, Google callback, certificate verify) and at each `<workspace>.elevityhub.com`. It calls only the LMS API of the same host (`/api/v1`, cookies). Admin screens are a separate repo (`bpco-lms-admin`).

## Single-workspace mode (this client copy, SW1)

This copy runs for one company. The build setting `environment.singleWorkspace` names the one workspace (the same name as the API's `SINGLE_WORKSPACE`); then every address is that workspace (`core/tenant/resolve-host.ts`): `/login` is always the company sign-in (no central sign-in, no "Sign in centrally" link), `/workspace-picker` and `/switch-workspace` send the person on, "Switch workspace" is never shown, and `buildTenantUrl` / `buildCentralUrl` stay on this address.

- `npm run dev` runs in this mode (`--configuration single`, `environment.single.ts`): open `http://localhost:4201/` (with SW17 below it has no sign-in page). `npm run dev:multi` is the normal product (`http://<name>.localtest.me:4201/login`).
- `environment.staging.ts` and `environment.prod.ts` name the workspace; `environment.ts`, `.live.ts` and `.mock.ts` (unit and browser tests) keep `null`, so the suites run as the normal product. The mode's tests: `core/tenant/resolve-host.spec.ts` and `core/tenant/single-workspace.spec.ts`.

## Profile page only shows the details (this client copy, SW32, SW33, SW38)

Build settings, `true` in `environment.single.ts`, `.staging.ts` and `.prod.ts`, `false` in the others: `profileViewOnly` (name and mobile as text, no Save or Cancel) and `profileHideCertificates` (no Certificates card on the profile page) and `completionHideCertificate` (no certificate card on the course completion page). `profileNumberLabel` (`'Karyakar number'` here, `null` in the others): the profile page shows the Employee ID under this name, and no Email row; the account menu at the top right shows it in place of the email (SW42). The pages `/profile/certificates` stay; the side menu, the course page, the home page and the notifications can still link to them.

## No sign-in page: sign-in from the client's app (this client copy, SW17)

People sign in to the client's own app and arrive here signed in. The build setting `environment.ssoOnly` (`true` in `environment.single.ts`, `.staging.ts` and `.prod.ts`, `false` in the others) switches it on; `core/auth/sso.ts` holds the rules.

- `/auth/callback?exchange=<code>` is the way in: the client's app gets that address from the API (`POST /sso/login-link`, the API's `SSO_API_KEY`).
- `/login`, `/forgot-password` and `/reset-password` send the person to `/signed-out` ("Sign in from the BPCO app", `features/auth/signed-out/`). Everything that sends a person to `/login` (guards, "Sign out", an ended session) lands there too. The page can carry `?reason=link|blocked|no-access|admin|later`; with a reason it also ends a session that was open in the browser.
- "Change password" (profile page, account menu, `/profile/change-password`) is hidden for a person who is only a learner: they have no password. Managers and instructors keep it.
- These pages stay, because the admin sign-in uses them: `/choose-password`, `/accept-invite`, `/2fa-reset`, `/2fa-reset/cancel`.
- `environment.ssoLoginUrl` (the address of the client's app, `null` today) adds a button to it on the signed-out page.
- Local: `npm run dev` has no sign-in page. Ask the local API for an address (docs `system/LOCAL-SETUP.md`, first section), or sign in on the admin app at `http://localhost:4200/admin/login`: the session is for `localhost`, so port 4201 is signed in too.
- `false` is the normal product, and that is what the unit and browser tests run. The tests of this part: `core/auth/sso.spec.ts` and the spec files next to the signed-out page, the callback page, the profile page, the app shell and the accept-invite page (SSO-F01 to SSO-F51).

## Arrival with the client's token, and the SSO test page (this client copy, SW26)

The client's own apps open each other with an encrypted token in the address. The LMS takes the same token (the API's `SSO_ENC_KEY`).

- `/sso?t=<token>` (`features/auth/sso/`): the address the client's app sends a person to. The page hands the token to the API (`POST /sso/token`), takes the one-time code from the answer and opens `/auth/callback` with it. Both moves replace the address, so the token does not stay in the history. A refusal ends on `/signed-out` with a reason; `later` is the reason for too many unreadable tokens from one network.
- `/sso-test` (`features/auth/sso-test/`, SW41): a page for testing, with a "Login" button for every learner (name, karyakar number, designation), a search and "Show more". It first asks for an access code (`SSO_TEST_CODE` on the API), because it needs no sign-in and shows real people; the code is kept for the browser tab. A button asks the API for the address the client's app would use and opens it with a full page load, so the whole path is the real one. The API serves it only with `SSO_TEST_PAGE=true` and a code set; otherwise the page says it is switched off.
- Both routes exist only with `ssoOnly` (guard `ssoOnlyPage`); in the normal product they go to `/login`. The calls are in `core/api/sso-api.service.ts`.
- Local: with `SSO_ENC_KEY`, `SSO_TEST_PAGE=true` and `SSO_TEST_CODE` in the API `.env`, open `http://localhost:4201/sso-test`.
- Tests: `features/auth/sso/sso-entry.component.spec.ts` (STK-F10 to STK-F14), `features/auth/sso-test/sso-test.component.spec.ts` (STK-F20 to STK-F27), and STK-F01 to STK-F04 in `core/auth/sso.spec.ts` and `features/auth/signed-out/signed-out.component.spec.ts`.

## Client branding (this client copy, SW4)

The screens show the client's name and logo in place of ElevityHub. It has two parts:

- **Name:** the build setting `environment.brandName` (`'BPCO'` in `environment.single.ts`, `.staging.ts` and `.prod.ts`, `null` in the others). `core/brand/brand.ts` gives it to the sign-in header, the certificate verify page, the sidebar, the install banner and the browser tab title (`BrandTitleStrategy`). The route titles in the code still say ElevityHub; the title strategy swaps the name.
- **Image files and page file:** the `single`, `staging` and `production` builds (`angular.json`) use `src/index.bpco.html` as the page and copy `brand/bpco/` over the product's files of the same name (icons, `manifest.webmanifest`). When `src/index.html` changes, make the same change in `src/index.bpco.html`.
- The files in `brand/bpco/` are made by `node brand/make-brand-files.mjs` in the docs repo, from one square icon and one horizontal logo. To change the logo run it with the new files; do not make the sizes by hand. Today they are a text logo (a "B" icon), until the client sends its logo.
- `null` is the normal product, and that is what the unit and browser tests run. The tests of this part: `core/brand/brand.spec.ts`.
- Not changed: the footer line with its Privacy and Terms links, texts that name ElevityHub support or an ElevityHub login, and the mails (open items in the docs `PENDING.md` section 13).

## Where the real documentation is

The docs repo `codebusterinfotech/bpco-lms-docs` (locally the `bpco-lms-docs` folder next to this one). **Read its `CLAUDE.md` first**: reading order by task, which doc covers this repo, and the rules for updating docs. Then `HANDOVER.md` for where work stands. Code map of this repo: `reference/lms-frontends.md` part B (routes, API calls, screens) and part C (multi-tenant touch points).

## Run, test, build

- Local: `npm run dev` (port 4201, proxy to the local API on 3000), open `http://acme.localtest.me:4201/login`. Do not use `npm run start:live` (it proxies to the real DEV server).
- Lint `npm run lint`; unit tests `npm run test:ci` (on Windows only from PowerShell with the `E:\` path); mock browser tests `npm run e2e` (fake API, port 4301); real browser tests `npm run e2e:real` against the API started on the e2e database (see `docs/testing/HOW-TESTS-RUN.md`).
- Build: `npm run build -- --configuration=staging` (DEV) or `--configuration=production` (prod).

## Deploy

- **This client copy (SW3):** a push to `single-workspace` runs `deploy-bpco.yml`: lint and unit tests, then a production build and a deploy to the BPCO server (`/var/www/bpco-lms/learner`, served at `/`). The browser suites are not part of it yet. The lines below describe the ElevityHub workflows; their files are still in `.github/workflows` and must not be run for this copy. Server details: docs `system/SERVERS-AND-DEPLOYS.md`. **How it gets there (SW50):** the workflow puts the build in the branch `bpco-release` of this repo (never edit that branch) and the server fetches it within a minute or two; `deploy/bpco/publish.sh` is a copy of the one in the API repo: change both.
- Push `develop-new`: tests (lint, unit, real and mock browser tests against API `develop-new`), then deploy to DEV.
- Push `main`: tests only. Prod deploys only by "Run workflow" on `deploy-prod.yml`.

## Rules

- Read the real code before any change; plan with a FURPS check (`docs/FURPS-RULES.md`) and tests that fail first; run only the related tests by name while working, the whole suites once before a push.
- Pushes and deploys need the owner's explicit yes. Never put secret values in code, docs or commits.
- Work in batches; docs are updated at the batch end as `docs/CLAUDE.md` section 5 says.
- Phone first: every learner screen works at 393 px. **Any change a learner sees needs the owner's OK first**, with before and after screenshots at phone and desktop width.
- Every setting and feature gets help text on its screen (self-serve product).
