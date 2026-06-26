# Elevity Hub — Learner UI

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

## Module 1 status

Foundation (config, design tokens, core services, auth shell) is in place.
The 7 auth screens (`learner-ui-packet/README.md` → "Screens (7)") are next; their
routes currently resolve to `PlaceholderComponent`.
