# CLAUDE.md: bpco-lms-learner (LMS learner app)

Loaded automatically for AI agents working in this repo. Written 2026-12-25 from the code on `main`.

## What this repo is

The Angular 21 PWA of the ElevityHub LMS for learners (PrimeNG 21, service worker). Served at `app.elevityhub.com` (common sign-in, workspace picker, Google callback, certificate verify) and at each `<workspace>.elevityhub.com`. It calls only the LMS API of the same host (`/api/v1`, cookies). Admin screens are a separate repo (`bpco-lms-admin`).

## Single-workspace mode (this client copy, SW1)

This copy runs for one company. The build setting `environment.singleWorkspace` names the one workspace (the same name as the API's `SINGLE_WORKSPACE`); then every address is that workspace (`core/tenant/resolve-host.ts`): `/login` is always the company sign-in (no central sign-in, no "Sign in centrally" link), `/workspace-picker` and `/switch-workspace` send the person on, "Switch workspace" is never shown, and `buildTenantUrl` / `buildCentralUrl` stay on this address.

- `npm run dev` runs in this mode (`--configuration single`, `environment.single.ts`): open `http://localhost:4201/login`. `npm run dev:multi` is the normal product (`http://<name>.localtest.me:4201/login`).
- `environment.staging.ts` and `environment.prod.ts` name the workspace; `environment.ts`, `.live.ts` and `.mock.ts` (unit and browser tests) keep `null`, so the suites run as the normal product. The mode's tests: `core/tenant/resolve-host.spec.ts` and `core/tenant/single-workspace.spec.ts`.

## Where the real documentation is

The docs repo `codebusterinfotech/bpco-lms-docs` (locally the `bpco-lms-docs` folder next to this one). **Read its `CLAUDE.md` first**: reading order by task, which doc covers this repo, and the rules for updating docs. Then `HANDOVER.md` for where work stands. Code map of this repo: `reference/lms-frontends.md` part B (routes, API calls, screens) and part C (multi-tenant touch points).

## Run, test, build

- Local: `npm run dev` (port 4201, proxy to the local API on 3000), open `http://acme.localtest.me:4201/login`. Do not use `npm run start:live` (it proxies to the real DEV server).
- Lint `npm run lint`; unit tests `npm run test:ci` (on Windows only from PowerShell with the `E:\` path); mock browser tests `npm run e2e` (fake API, port 4301); real browser tests `npm run e2e:real` against the API started on the e2e database (see `docs/testing/HOW-TESTS-RUN.md`).
- Build: `npm run build -- --configuration=staging` (DEV) or `--configuration=production` (prod).

## Deploy

- Push `develop-new`: tests (lint, unit, real and mock browser tests against API `develop-new`), then deploy to DEV.
- Push `main`: tests only. Prod deploys only by "Run workflow" on `deploy-prod.yml`.

## Rules

- Read the real code before any change; plan with a FURPS check (`docs/FURPS-RULES.md`) and tests that fail first; run only the related tests by name while working, the whole suites once before a push.
- Pushes and deploys need the owner's explicit yes. Never put secret values in code, docs or commits.
- Work in batches; docs are updated at the batch end as `docs/CLAUDE.md` section 5 says.
- Phone first: every learner screen works at 393 px. **Any change a learner sees needs the owner's OK first**, with before and after screenshots at phone and desktop width.
- Every setting and feature gets help text on its screen (self-serve product).
