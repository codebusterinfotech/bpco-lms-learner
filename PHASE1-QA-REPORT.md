# Phase 1 — Final QA Report

**Branch:** `phase1-final-qa` (from `main`) · **Status:** all fixes committed, build-green, e2e-green, visually verified on the faithful mock · **Deploy to dev.demo:** _pending your go-ahead_ (see bottom).

Scope: exhaustive visual + behavioural QA of the completed learner modules (M1 auth, M2 profile/shell, M4 library + course player + quiz + completion, M6 certificates) against the mockups, fixing everything client-side. Governed by four decisions you made:

1. **Mobile** — close real mobile gaps only (keep the single responsive-web layout).
2. **Nav/IA** — converge to the mockup information architecture.
3. **Mockups win** where they conflict with design tokens.
4. **Phase-1 bar** — fix everything client-side; only genuinely backend-dependent items are logged.

---

## What was fixed (7 batches, 5 commits)

### Batch 1–2 · Cross-cutting styles + lesson viewers (`e5d6b74`)
- Active sidebar nav = solid tenant-brand fill + white text (was soft tint) — per L01.
- Disabled primary buttons = 42%-tint brand fill (was flat grey).
- Auth footer links use the brand colour.
- Mark-complete **locked** state recoloured to soft brand-bg/brand-dark (was an off-palette colour).
- **Text viewer**: HTML now sanitised with DOMPurify before `bypassSecurityTrustHtml` — **fixes a stored-XSS vector**.
- **YouTube viewer**: full rewrite onto the real YouTube IFrame Player API — genuine watch-progress tracking (monotonic %, saves every ≥3%), poster→player, graceful plain-iframe fallback on API failure. _(Verified: the real player mounts.)_
- **External-link viewer**: the engagement gate is now a branded confirmation card ("Have you finished reviewing this resource?" → orange "Yes, I have reviewed it", disabled until the resource is opened) instead of a bare checkbox.
- **Gallery viewer**: touch swipe (left/right) to change slides.

### Batch 3–4 · Quiz + completion + PDF (`0bd893a`)
- Quiz **failed-and-locked** result: score ring + sublabel show the **best** attempt (not the last); banner reads "You did not pass the assessment" + admin-referral copy + padlock icon.
- Quiz **exit confirmation** dialog on the X / back control (mid-attempt).
- Quiz intro: "Passing score" label, richer rules (change/navigate back, submit locks, timer auto-submit), "Rules and guidelines".
- Completion: new **DELAYED** certificate state (30s "taking longer than expected — tap to try again" + retry); verified-completion shows the real certificate id, not the raw enrolment id; relabelled the misleading "To complete" stat.
- **PDF worker** served as a static asset — resolves in **both** Vite dev (`ng serve`) and esbuild prod, fixing the dev-server overlay and removing a fragile relative-`node_modules` path.

### Batch 5 · Library home (`bc25886`)
- "See all" links deep-link to My Courses with the matching status filter (Continue→active, Due soon→overdue, Recently completed→completed); My Courses reads `?filter=` and pre-selects the tab.
- "N **courses** in progress" wording.

### Batch 6 · Nav / IA convergence (`cc5c86a`)
- Sidebar reworked to the mockup IA: **Home · My Courses · Browse** (was Catalog) **· Activity**, plus a new **Settings** group (**My Profile · Preferences**).
- **Activity** + **Preferences** are M5 placeholders (no route yet) — greyed with a "Soon" pill, matching the mockup's placeholder nav.
- **Certificates removed from the top-level nav**; the cert library now lives under **My Profile → "My content → Certificates"**. This is also the **only cert entry point on mobile** (the mobile topbar + bottom nav carry no cert tab) — **fixes the mobile-certs-unreachable gap.**
- New Browse / Activity / Preferences nav icons. Bottom nav (Home · Courses · Search · Profile) already matched.

### Batch 7 · Cert meta, relative-time, profile error, course eyebrow (`3678813`)
- Cert library keeps the **"Issued X ago · <issue date>"** line on every card incl. expired/revoked (mockup 01 — status carried by the badge).
- Relative-time forces **month granularity past a year** ("13 months ago" vs the coarse "over 1 year ago"), matching the mockups.
- **Profile**: a failed `GET /me` now shows a **retry box** instead of a stuck skeleton.
- **Course category eyebrow** already works on live (optional field); the mock course-detail builder was dropping `category` — now included, so the eyebrow shows in dev/QA too.

---

## Verification

- **Build:** `npm run build` (production, mock OFF) — **green** after every batch.
- **e2e:** `npm run e2e` — **129 tests, all green** (Playwright, desktop + mobile projects). Two m4-learn assertions were updated for intentional UI changes ("See all" now carries `?filter=`; the external-link confirm is a card+button, not a checkbox).
- **Visual (on the faithful mock, Alice @ acme):** nav-IA + active-fill · profile + "My content → Certificates" (desktop **and** mobile) · cert library (status pills, "Issued 13/16 months ago", mobile-responsive) · course detail + **COMPLIANCE** eyebrow · YouTube real player mounts · external-link confirmation card · mark-complete locked colour · library "2 courses in progress" · mobile bottom nav (Home/Courses/Search/Profile). All render per mockup.

---

## Backlog — not fixed client-side (with reason)

**Backend / data-contract dependent** (cannot be done in the client):
- **Learning metrics** — "Time spent" and "Quiz-score average" (course-shell meta row, completion "Time invested", library time-invested stat) have no M4 endpoint. The completion/library time stats currently use a duration proxy.
- **Quiz question count** — `QuizMeta` has no `question_count`, so the intro "Questions" tile and the "· N questions" meta line can't be shown (only `AttemptCore.total_questions` exists, post-start).
- **Recently-completed per-course score** — the home feed's completed items carry no score field.
- **Weekly-activity chart / learning streak** — no endpoint.

**Deliberate design divergences (recommend keeping; your call):**
- **Completion screen** — two conflicting mockups shipped (M4 L14 vs M6 07); the app implements L14 (player owns completion). Recommend keeping L14.
- **Rendered certificate artwork** (cert detail) — ours is arguably cleaner (name underline, signature block); differs from the mockup internals.
- **Completion cert-card copy** — kept the current signatory + cert-id card over L14's compliance-audit framing.

**Low severity (cosmetic tail):**
- Course "Continue where you left off" eyebrow case; course total-duration format (`1 hr 58 min` vs `~3h`); cert list sort order (grouped vs interleaved); library card `cover_image_url` (the mockup itself renders gradients; no cover data); My Courses nav count badge (needs course-count data plumbed into the shell).

**Deferred (works today, larger/riskier rewrite):**
- PDF continuous-scroll layout (current paged viewer works); external-link 422 toast (needs a toast layer that doesn't exist yet).

---

## Pending: deploy to dev.demo

Everything is committed on `phase1-final-qa` and verified. I did **not** auto-deploy — the nav-IA restructure is a large, visible change to the shared dev environment and you should see it first (screenshots above / in the session). When you're happy, deploy with:

```bash
git checkout develop && git merge --no-ff phase1-final-qa && git push origin develop
```

(That triggers `.github/workflows/deploy-dev.yml` → dev.demo.) Then I can re-run the visual pass against the live site. Tell me to proceed and I'll run it.
