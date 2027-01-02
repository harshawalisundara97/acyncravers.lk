# acyncravers.lk — QA Fix Plan

> Source: [QA_FULL_AUDIT_REPORT.md](QA_FULL_AUDIT_REPORT.md) (audit of `2bc8276`, 2026-12-01). Planned 2026-12-01.
> Verification: HEAD was still `2bc8276` with a clean tree when this plan was written, so **no defect is `ALREADY FIXED` or `CHANGED`**. Every cited file was re-read; root causes the report marked "Not verified" are confirmed below where noted.
> **Since 2027-01-01:** open items are queued in [TASK.md](../TASK.md), and all work happens on `main`. Ignore the branch names and pull request steps below. For O-4, block force pushes only.
> Old workflow: one task per fresh session — "Implement T-xx from docs/QA_FIX_PLAN.md". Branch `fix/T-xx-short-name`, never commit to `main`. CODE task entries are mirrored in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).
> `qa-evidence/` screenshots were not supplied, so the report's 7 evidence links don't resolve (listed at the top of the report). None were recreated.

## Summary
| ID | Title | Pri | Kind | Defects | Size | Depends on |
|---|---|---|---|---|---|---|
| O-1 | Isolate Preview: own Neon branch + Deployment Protection | P0 | OWNER | DEF-001, DEF-008 | S | — |
| O-2 | Vendor payment path: bank details + PayHere sandbox | P0 | OWNER | DEF-002 | S | O-1 |
| O-3 | Remove or hide demo data on production | P1 | OWNER | DEF-009 | S | O-1 |
| O-4 | Branch protection on `main` | P1 | OWNER | DEF-011 | S | T-23 |
| O-5 | Re-test BLOCKED audit areas on isolated Preview | P1 | OWNER + QA | §M | M | O-1, O-2 |
| T-23 | CI: GitHub Actions (lint, typecheck, vitest, build) | P1 | CODE | DEF-011 | S | — |
| T-24 | Security headers + CSP | P1 | CODE | DEF-005 | S | Decision D4 |
| T-25 | Rate limiting (sign-in/up, order lookup, coupon, checkout) | P1 | CODE | DEF-003 | M | Decision D1 |
| T-26 | Guest COD abuse guard (CAPTCHA + open-order cap) | P1 | CODE | DEF-004 | S | T-25, Decision D2 |
| T-27 | Password reset | P1 | CODE | DEF-006 | M | T-25 |
| T-28 | Email verification | P1 | CODE | DEF-006 | M | T-27, Decision D3 |
| T-29 | Mobile header: menu reachable at 360 px, no overflow at 768 px | P1 | CODE | DEF-023 | S | — |
| T-30 | Home CLS + self-hosted hero image | P2 | CODE | DEF-010, DEF-014 | S | Decision D6 |
| T-31 | SEO: robots, sitemap, noindex off-production, soft-404 investigation | P2 | CODE | DEF-015, DEF-016, DEF-008 (code part) | M | — |
| T-32 | Data model: booking/review cascades → Restrict/SetNull | P2 | CODE | DEF-012 | M | Decision D5 |
| T-33 | Upload signing scoped by role/folder + byte limit | P2 | CODE | DEF-013 | S | — |
| T-34 | UX polish: cart summary, dates, vendor copy, sign-in redirect | P3 | CODE | DEF-017, DEF-019, DEF-020, DEF-021 | S | — |
| T-35 | Accessibility: skip link + `/shop` heading order | P3 | CODE | DEF-022 | S | — |
| T-36 | Docs refresh (CLAUDE.md, PROGRESS.md, LAUNCH_CHECKLIST.md) | P3 | CODE (docs) | DEF-018 | S | O-1, O-2 |

Counts: OWNER 5 (P0 2 · P1 3) · CODE 14 (P1 7 · P2 4 · P3 3).

Suggested order: O-1 → O-2 → T-23 → O-4 → T-36 → T-29 → T-24 → T-25 → T-26 → T-27 → T-28 → O-3 → O-5 → P2 → P3.

### Priority notes (not silently re-ranked)
- **DEF-018 (INFO, P3)**: stale docs ("nothing deployed", "no commits yet") mislead every new session — recommend running T-36 early, right after O-1/O-2.
- **DEF-023 (MEDIUM)**: kept P1 — on phones narrower than ~378 px a signed-in user cannot reach Shop/Rentals/Events/Wishlist at all.
- **DEF-012 (LOW)**: kept P2 — latent (no delete UI today), but the migration gets harder once real bookings exist.

## Decisions for the owner
| # | Decision | Options and trade-offs | Blocks |
|---|---|---|---|
| D1 | Rate-limit store | **(a) Upstash Redis + `@upstash/ratelimit`** — new dependency + account; correct across Vercel serverless instances; sliding window built in. **(b) Postgres table in Neon** — no new dependency; one migration; one extra DB write per attempt (Neon latency, row cleanup needed). **(c) Vercel WAF rate-limit rules** — no code; per-IP only (no per-account lockout); plan-dependent; server actions POST to page URLs, so rules are hard to target. | T-25 |
| D2 | Guest checkout CAPTCHA | **(a) Cloudflare Turnstile** — free, invisible mode, server check via `fetch` (no npm dependency), new account + site key. **(b) hCaptcha** — similar, more visible challenges. **(c) None** — rely on T-25 limits + per-phone cap only. | T-26 |
| D3 | Email verification scope | **(a) Gate vendor applications + reviews only** — customers can still check out right away. **(b) Block sign-in until verified** — strongest, adds friction, needs a resend flow. Real sends need Resend live (T-13 owner step). | T-28 |
| D4 | CSP rollout | **(a) `Content-Security-Policy-Report-Only` first**, enforce after a clean week. **(b) Enforce immediately.** A nonce-based CSP makes every page dynamic (conflicts with Cache Components/prerendering), so T-24 proposes a static policy either way. | T-24 |
| D5 | Booking/review deletion rule | **(a) `Restrict`** — deleting a user/shop with bookings fails; simplest. **(b) `SetNull` + snapshots** (like `Order`) — records survive, needs nullable columns + snapshot fields. | T-32 |
| D6 | Hero image hosting | **(a) `/public`** — simplest, served from Vercel's CDN. **(b) Cloudinary** — needs prod Cloudinary keys (unknown whether set). | T-30 |

## OWNER tasks

### O-1 — Isolate Preview (P0 · DEF-001, DEF-008)
Problem: Prod and Preview share one database and Preview is public/indexable (report §F DEF-001, DEF-008).
1. Neon console → project → **Branches → Create branch** from `main`, name `preview`. Copy its **pooled** and **direct** connection strings (`?sslmode=require`).
2. Vercel → Project → Settings → **Environment Variables** → `DATABASE_URL`: make sure the Production value is the prod pooled URL with only **Production** ticked; add a second `DATABASE_URL` with the `preview` branch pooled URL and only **Preview** ticked.
3. Migrate and seed the preview branch from your machine: `DATABASE_URL="<preview direct url>" npx prisma migrate deploy`, then `DATABASE_URL="<preview direct url>" SEED_ADMIN_EMAIL=<test admin email> SEED_ADMIN_PASSWORD=<test password> npx prisma db seed`.
4. Set a Preview-only `NEXT_PUBLIC_SITE_URL` (the preview host), so canonical URLs and PayHere return/notify URLs don't point at prod. Give Preview its own `AUTH_SECRET` and `CRON_SECRET`.
5. Vercel → Settings → **Deployment Protection** → enable **Vercel Authentication** for Preview deployments. Redeploy Preview.
6. Check: open the same product on both hosts — variant IDs differ (ENV-003 passes); Preview asks for a Vercel login (ENV-004 passes).
- If steps 1–3 can't be done now: Vercel → Settings → Git → turn Preview deployments off until they can.

### O-2 — Vendor payment path (P0 · DEF-002)
Problem: no card option, notify → 503, no bank details (report §F DEF-002).
1. Vercel → Environment Variables (Production): set `PLATFORM_BANK_DETAILS` in the `.env.example` format (`Bank: … | Branch: … | Account name: … | Account no: …`).
2. PayHere sandbox (sandbox.payhere.lk) → Settings → Domains & Credentials: add `acyncravers-lk.vercel.app` (and later `acyncravers.lk`), wait for approval, copy that domain's merchant secret.
3. Set for Production (and for Preview with the preview host's credentials if you test there): `PAYHERE_MODE=sandbox`, `PAYHERE_MERCHANT_ID`, `PAYHERE_MERCHANT_SECRET`. Leave `PAYHERE_NOTIFY_URL` empty (defaults to `NEXT_PUBLIC_SITE_URL/api/payhere/notify`). Optional: `PAYHERE_APP_ID`, `PAYHERE_APP_SECRET` (Subscription Manager; needs whitelisted IPs — LAUNCH_CHECKLIST §4).
4. Redeploy. Check: `/vendor/subscription` shows the bank details (ENV-007, VEN-004) and the card option; an unsigned `POST /api/payhere/notify` returns 400, not 503 (ENV-005, SEC-008).
5. Run LAUNCH_CHECKLIST §5 smoke test **on Preview** once O-1 is done.

### O-3 — Demo data on production (P1 · DEF-009)
Not created by `prisma/seed.ts` (no demo vendor there) — it was added by hand.
1. Sign in to production as the demo vendor → `/vendor/products` → archive "T shirt".
2. Or as admin → `/admin/products` → hide it with a reason. There is no vendor suspend action yet, so the shop page itself stays reachable (empty) until a suspend/delete exists.
3. Keep demo data only on the Preview branch (O-1).
4. Check: `/shop` and the home page no longer list "Test Vendor (demo)" (ENV-011).

### O-4 — Branch protection (P1 · DEF-011, after T-23)
1. GitHub → repo → Settings → Branches → **Add rule** for `main`: require a pull request; require the **CI** status check (job name from T-23); block force pushes.
2. Check: a PR with a failing test can't be merged.

### O-5 — Re-test BLOCKED areas (P1 · report §M, after O-1 + O-2)
1. On Preview (own DB) create test accounts: customer (sign-up), vendor (apply + approve), admin (seeded). Keep credentials out of the repo.
2. Run (you sign in; an agent may drive the browser): AUTH-003/004/005/009, CHK-004/005/008, PAY-001 + SEC-008 (sandbox card), VEN-008 (product/rental/coupon/slip/order/booking writes), ADM-001 (each admin module), wishlist + reviews, Cloudinary upload, RESP-005 (1440 px + signed out), A11Y-007 (contrast), DB-004 (read-only SQL on the preview branch).
3. Run the suites locally: `npm run lint && npm run typecheck && npm test && npm run test:e2e` (QA-001, CHK-006).
4. Append results to `docs/QA_FULL_AUDIT_REPORT.md` as a re-test section; new defects get new DEF ids and tasks.

## CODE tasks
Shared rules: Zod for all input; `requireRole`/`requireUser` from `@/lib/auth/guards`; integer cents; session reads inside `<Suspense>`; Cache Components rules (no `new Date()`/random in prerendered components); theme tokens only. Tests are Vitest files next to the code (`*.test.ts(x)`) in the existing mock style. Done = lint, typecheck, `npm test`, build pass (+ browser check for UI), PROGRESS.md + IMPLEMENTATION_PLAN.md updated, PR — never a direct commit to `main`.

### T-23 — CI: GitHub Actions (P1 · DEF-011 · S)
- **Problem:** no `.github/` — Vercel deploys `main` with no gate (report ENV-008, DEF-011).
- **Files:** new `.github/workflows/ci.yml`; reads `package.json` scripts (`lint`, `typecheck`, `test`, `build`).
- **Approach:** on `pull_request` and `push` to `main`: Node 22, `npm ci` (`postinstall` runs `prisma generate`), `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Build env: dummy non-secret values in the workflow (`DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_SITE_URL`) — first confirm whether `next build` queries the DB (prerendered `"use cache"` reads); if it does, add a Postgres service container + `prisma migrate deploy`. E2E (`npm run test:e2e`) as a second job with a `postgres` service — may follow later.
- **Migration:** no.
- **Tests:** none new; runs the existing suite.
- **Acceptance:** a PR shows a green **CI** check; a deliberately failing test turns it red; ENV-008 passes.
- **Notes:** no secrets in the workflow; npm cache via `actions/setup-node`; pin action versions.
- **Branch:** `fix/T-23-ci`.

### T-24 — Security headers + CSP (P1 · DEF-005 · S)
- **Problem:** only HSTS is sent; the site can be framed (SEC-013, DEF-005).
- **Verified:** `next.config.ts` has no `headers()`.
- **Files:** `next.config.ts` (`async headers()`); optional new `src/lib/security/headers.ts` (pure builder) + `headers.test.ts`.
- **Approach:** for `/:path*`: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and a static CSP — `default-src 'self'`; `img-src 'self' data: blob: https://res.cloudinary.com` (+ hero host until T-30); `connect-src 'self' https://api.cloudinary.com`; `form-action 'self' https://sandbox.payhere.lk https://www.payhere.lk` (PayHere checkout is a form POST; add `accounts.google.com` if Google sign-in is on); `frame-ancestors 'none'`; `script-src 'self' 'unsafe-inline'` (Next inline bootstrap without nonces); `style-src 'self' 'unsafe-inline'`; `font-src 'self'` (confirm fonts come from `next/font`). Header name per D4.
- **Migration:** no.
- **Tests:** unit-test the builder (directives present, PayHere/Cloudinary hosts allowed); `curl -I` locally and on Preview.
- **Acceptance:** SEC-013 passes (all five headers present); home, PDP, checkout incl. PayHere sandbox redirect, vendor image upload and sign-in work with no CSP violations in the console.
- **Notes:** `'unsafe-inline'` scripts weaken XSS defence — a nonce CSP would force dynamic rendering; revisit later. Don't duplicate Vercel's HSTS.
- **Branch:** `fix/T-24-security-headers`.

### T-25 — Rate limiting (P1 · DEF-003 · M)
- **Problem:** no throttling on sign-in/up, order lookup, coupon or checkout (SEC-014, SEC-016, DEF-003).
- **Verified:** no rate-limit code in `src/`.
- **Files:** new `src/lib/rate-limit/` (store per D1 + `limit(key, rule)` helper + tests); `src/lib/auth/actions.ts` (`signInWithPassword`, `signUpWithPassword`); `src/auth.ts` (Credentials `authorize` — `/api/auth/callback/credentials` can be POSTed directly, bypassing the server action); `src/lib/orders/actions.ts` (`trackOrder`); `src/lib/checkout/actions.ts` (`quoteCart` with a coupon, `placeOrder`). D1(b) adds a Prisma model + migration; D1(a) adds keys to `.env.example`.
- **Approach:** key by IP (`x-forwarded-for` first hop on Vercel) and by account/email/phone/order no. Starting rules (tune in-task): sign-in 5 failures / 15 min per email + 20 / 15 min per IP; sign-up 5 / hour per IP; `trackOrder` 10 / 15 min per IP; coupon checks 20 / 10 min per IP; guest `placeOrder` 10 / hour per IP. Refuse with the existing error shapes and a generic "Too many attempts. Try again in a few minutes."; never reveal whether an email exists. Decide fail-open vs fail-closed if the store is down and document it.
- **Migration:** only with D1(b) — then `migrate deploy` against the direct Neon URL before promote.
- **Tests:** `src/lib/rate-limit/*.test.ts` (window, reset, key separation); extend `src/lib/orders/actions.test.ts`, `src/lib/checkout/actions.test.ts`; new `src/lib/auth/actions.test.ts` (none exists today). E2E: no change expected (one guest order stays under the limits) — confirm.
- **Acceptance:** SEC-014 and SEC-016 pass: the 6th wrong password for one email within 15 min is refused even with the right password and allowed after the window, also via direct POST to the credentials callback; lookup/coupon/checkout limits refuse at the threshold.
- **Notes:** mobile carrier CGNAT means many Sri Lankan users share an IP — keep IP limits generous, per-account tighter. Admin accounts get the same rule.
- **Branch:** `fix/T-25-rate-limiting`.

### T-26 — Guest COD abuse guard (P1 · DEF-004 · S)
- **Problem:** guest COD orders decrement stock with no throttle or CAPTCHA (SEC-015, DEF-004).
- **Verified:** `placeOrder` → `placeCodOrder` (`src/lib/checkout/server.ts`) with no guard.
- **Files:** `src/lib/checkout/actions.ts`, `src/lib/checkout/server.ts` (open-order count inside the transaction), `src/lib/checkout/rules.ts` (cap constant), `src/components/cart/checkout-form.tsx` (widget per D2), `.env.example` (CAPTCHA keys per D2), T-24 CSP (CAPTCHA hosts).
- **Approach:** guests only: verify the CAPTCHA token server-side (`fetch`, no SDK) before any DB work; cap open (not delivered/cancelled) guest COD orders per normalised phone (e.g. 3) inside the order transaction. CAPTCHA hidden when keys are unset (like PayHere), so dev/E2E keep working.
- **Migration:** no (add an index only if the count query needs one — then yes).
- **Tests:** extend `src/lib/checkout/actions.test.ts` (token missing/invalid → refused; keys unset → skipped) and `src/lib/checkout/server.test.ts` (cap reached → refused; cancelled orders don't count). E2E: unchanged while E2E has no CAPTCHA keys — confirm.
- **Acceptance:** SEC-015 passes: a 4th open guest COD order for one phone is refused; with keys set, a guest order without a valid token is refused; CHK-004 still passes.
- **Branch:** `fix/T-26-guest-checkout-guard`.

### T-27 — Password reset (P1 · DEF-006 · M)
- **Problem:** no forgot-password flow; `/admin/users` is read-only (AUTH-006, DEF-006).
- **Verified:** no reset code; `VerificationToken` model exists in `prisma/schema.prisma`; `sendEmail` in `src/lib/notifications/adapters.ts`.
- **Files:** new `src/app/(auth)/forgot-password/page.tsx`, `src/app/(auth)/reset-password/page.tsx`; `src/lib/auth/actions.ts`, `src/lib/auth/schemas.ts`, `src/lib/auth/password.ts`; `src/components/auth/auth-form.tsx` ("Forgot password?" link); `src/lib/notifications/messages.ts` (reset email).
- **Approach:** request: always answer "If an account exists, we sent a link" (no enumeration); random token (≥ 32 bytes), store only its SHA-256 hash in `VerificationToken` (identifier `reset:<email>`, 30-min expiry, older ones deleted); email the link via `sendEmail` (test mode logs it). Reset: Zod-validate with the sign-up password rules, look up the hashed token, check expiry, update `passwordHash` and delete the token in one transaction. Google-only accounts get the same neutral answer. Both actions rate-limited via T-25.
- **Migration:** no.
- **Tests:** `src/lib/auth/actions.test.ts` (unknown email neutral, expired/used token refused, password changed, token deleted); `src/lib/notifications/messages.test.ts` for the email text.
- **Acceptance:** AUTH-006 passes: request → link in the test-mode log → new password works, old one doesn't; link can't be reused; expired link refused.
- **Notes:** JWT sessions can't be revoked server-side (existing sessions survive a reset) — note it. Real emails need `NOTIFICATIONS_MODE=live`, `RESEND_API_KEY`, `EMAIL_FROM` (T-13 owner step); done in test mode. Link built from `NEXT_PUBLIC_SITE_URL`.
- **Branch:** `fix/T-27-password-reset`.

### T-28 — Email verification (P1 · DEF-006 · M)
- **Problem:** any address can be registered unverified (AUTH-007, DEF-006).
- **Files:** `src/lib/auth/actions.ts` (send on sign-up; verify + resend actions); new `src/app/(auth)/verify-email/page.tsx`; gates per D3 in `src/lib/vendors/actions.ts` (application submit) and the reviews action in `src/lib/reviews/`, or in `src/auth.ts` `authorize` for D3(b). `User.emailVerified` already exists.
- **Approach:** reuse T-27's token helper (identifier `verify:<email>`, 24 h expiry); set `emailVerified` on success; banner + "Resend link" for unverified users; Google sign-ins count as verified. Rate-limited via T-25.
- **Migration:** no.
- **Tests:** extend `src/lib/auth/actions.test.ts`, vendors and reviews action tests (unverified → refused). E2E: `e2e/phase1.spec.ts` must verify the vendor's email (link from the test-mode log) — update the spec.
- **Acceptance:** AUTH-007 passes: a new account stays unverified until the link is opened; gated actions refuse unverified users with a clear message.
- **Notes:** existing users have `emailVerified = null` — owner decides: backfill as verified (data script, approval) or ask them to verify.
- **Branch:** `fix/T-28-email-verification`.

### T-29 — Mobile header (P1 · DEF-023 · S)
- **Problem:** the signed-in header needs ~378 px, pushing the menu button off-screen at 360 px; the document is 790 px wide at 768 px (RESP-002, RESP-003, DEF-023).
- **Root cause (verified in code):** in `src/components/layout/site-header.tsx` the logo has no `min-w-0`/`shrink`; `src/components/layout/user-nav.tsx` shows the dashboard link + Sign out at every width and Wishlist/Orders/Bookings from `sm`; from `md` the main nav is visible too, so the 768 px row overflows. The mobile `<details>` menu holds only `mainNav` (no account links).
- **Files:** `site-header.tsx`, `user-nav.tsx`, `nav-links.ts`, `site-header.test.tsx`.
- **Approach:** below `sm`: logo, cart and menu only; dashboard link, Wishlist, Orders, Bookings and Sign out move into the mobile menu (session read stays in `<Suspense>`). Between `md` and `lg`: keep account links in the menu (or show the menu button until `lg`) so the row fits 768 px. Add `min-w-0`/`truncate`/`whitespace-nowrap` where needed.
- **Migration:** no.
- **Tests:** extend `src/components/layout/site-header.test.tsx` (menu has account links when signed in; Sign in when signed out). E2E: check `e2e/phase1.spec.ts` header selectors (e.g. "My shop") still work at its viewport.
- **Acceptance:** RESP-002 passes at 360 px (menu button visible, no horizontal scroll) and RESP-003 at 768 px (`document.documentElement.scrollWidth === 768`) on the audit's 10 pages, as vendor, admin, customer and signed out; RESP-001 (390 px) and RESP-004 still pass.
- **Branch:** `fix/T-29-mobile-header`.

### T-30 — Home CLS + self-hosted hero (P2 · DEF-010, DEF-014 · S)
- **Problem:** home CLS ≈ 0.46 from `IMG.sh-fallback`; hero images hot-linked from `cdn.21st.dev` (PERF-002, PERF-004).
- **Root cause:** partially verified — `src/components/ui/liquid-sculpture-hero.tsx:1660` renders `<img className="sh-fallback">` with no width/height/aspect-ratio, and `.sh-fallback` is `position:absolute`, sized later by script. **Confirm the shifting element with a Performance trace first.**
- **Files:** `src/components/ui/liquid-sculpture-hero.tsx` (default image URLs ~lines 1113–1116, fallback img), `src/app/page.tsx` (props), `public/` (images, per D6), T-24 CSP `img-src`.
- **Approach:** reserve the hero box (fixed height / `aspect-ratio` on the stage and img before load); download the 4 webp files (check the 21st.dev licence allows self-hosting) into `public/hero/` or Cloudinary; pass them as props rather than editing vendored defaults where possible.
- **Migration:** no.
- **Tests:** CLS measured in the browser (`PerformanceObserver` `layout-shift`) before/after, 3 loads, desktop + 390 px.
- **Acceptance:** PERF-002 home CLS < 0.1; PERF-004 no requests to `cdn.21st.dev`; SHOP-001 still 0 console errors.
- **Branch:** `fix/T-30-home-cls-hero`.

### T-31 — SEO: robots, sitemap, noindex, soft 404 (P2 · DEF-015, DEF-016, DEF-008 code part · M)
- **Problem:** `robots.txt` and `sitemap.xml` 404; Preview indexable; unknown slugs return 200 (SHOP-015, SHOP-017, ENV-004).
- **Verified:** no `src/app/robots.ts` / `sitemap.ts`; no noindex logic.
- **Files:** new `src/app/robots.ts`, `src/app/sitemap.ts`; `src/lib/storefront/queries.ts` (list visible products/vendors/categories/rentals/events via the existing visible-where helpers); `src/app/layout.tsx` metadata (`robots` noindex when `VERCEL_ENV !== "production"`); detail pages under `src/app/shop/`, `src/app/categories/`, `src/app/events/`, `src/app/rentals/`.
- **Approach:** robots: production allows all, disallows `/admin`, `/vendor`, `/checkout`, `/orders`, links the sitemap; other envs `Disallow: /`. Sitemap: static routes + visible entities (follow Cache Components rules). Soft 404: **root cause TBD — investigate first.** PROGRESS.md says the lookup streams inside `<Suspense>`, so the 200 status is already sent; try resolving the slug and calling `notFound()` before the first Suspense boundary. If that breaks prerendering, mark DEF-015 WON'T FIX with evidence and keep `noindex`.
- **Migration:** no.
- **Tests:** unit tests for robots/sitemap output (production vs preview) with mocked queries; `src/lib/storefront/queries.test.ts` for new queries.
- **Acceptance:** SHOP-017 passes (both 200; sitemap lists only visible entities); Preview serves noindex + `Disallow: /` (ENV-004 code part); SHOP-015 passes (HTTP 404) or is documented as a known limitation.
- **Branch:** `fix/T-31-seo`.

### T-32 — Booking/review cascade rules (P2 · DEF-012 · M)
- **Problem:** `RentalBooking` and `Review` rows are deleted with their user/vendor/rental (DB-002, DEF-012).
- **Verified:** `prisma/schema.prisma` — `Review` product/vendor/customer and `RentalBooking` rentalItem/vendor/customer are all `onDelete: Cascade` with required FK columns.
- **Files:** `prisma/schema.prisma`, new migration in `prisma/migrations/`, `src/lib/bookings/` and `src/lib/reviews/` code reading those relations (null handling for D5(b)), pages under `src/app/bookings/` and `src/app/vendor/bookings/`.
- **Approach:** per D5 — (a) `onDelete: Restrict`; or (b) optional FKs with `SetNull` + snapshot columns (e.g. shop name, customer name/phone; bookings already snapshot item name/price), backfilled in the migration. Review on product delete may stay `Cascade` — decide in-task and note it.
- **Migration:** **yes** — run `migrate deploy` against the **direct** Neon URL before promote; try it on the Preview branch first.
- **Tests:** extend bookings/reviews tests for null relations (D5(b)); real-DB check that deleting a user with a booking is refused (a) or keeps the booking (b).
- **Acceptance:** DB-002 passes.
- **Branch:** `fix/T-32-booking-cascades`.

### T-33 — Upload signing scope (P2 · DEF-013 · S)
- **Problem:** any signed-in user can sign uploads into any folder; size is checked only from the client-sent `size` (SEC-021).
- **Verified:** `src/lib/uploads/actions.ts` `signImageUpload` calls only `requireUser()`; folders in `src/lib/uploads/limits.ts` (`UPLOAD_FOLDERS`).
- **Files:** `src/lib/uploads/actions.ts`, `src/lib/uploads/limits.ts` (folder → allowed roles), `src/lib/uploads/cloudinary.ts`, tests `actions.test.ts`, `limits.test.ts`, `cloudinary.test.ts`.
- **Approach:** `products`/`rentals`/`payment-slips` → VENDOR, `events` → ADMIN, `vendor-applications` → any signed-in user; check the DB role (`requireRole`). Bytes: a signed upload param can't cap file size, so either an upload preset with a max file size or checking `bytes` when the save verifies the upload — pick in-task and document.
- **Migration:** no.
- **Tests:** customer signing `events` → refused; vendor `products` → ok; oversize upload refused at save.
- **Acceptance:** SEC-021 passes.
- **Branch:** `fix/T-33-upload-scope`.

### T-34 — UX polish (P3 · DEF-017, DEF-019, DEF-020, DEF-021 · S)
- **Root causes (verified):**
  - DEF-019: `src/lib/checkout/rules.ts:79-85` pushes problem lines to `problems` and skips them, so the subtotal excludes them (0.00 when every line has a problem); `src/lib/cart/cart.ts:60` silently drops lines that fail `cartItemSchema`.
  - DEF-020: `toLocaleDateString("en-LK")` with no options resolves to `en` → `12/31/2026` (reproduced on local Node, ICU 78.2), and there is no `timeZone`, so dates can be a day off. Used in `src/app/vendor/page.tsx:43`, `src/app/vendor/subscription/page.tsx`, `src/app/admin/subscriptions/page.tsx`, `src/app/admin/vendors/page.tsx`, `src/app/admin/vendors/[id]/page.tsx`. `src/lib/coupons/rules.ts:111` already does it right.
  - DEF-021: `src/app/become-a-vendor/page.tsx:74` shows "Next, choose a plan" for every `APPROVED` vendor without checking the live subscription.
  - DEF-017: `src/app/(auth)/sign-in/page.tsx` and `sign-up/page.tsx` never check the session.
- **Files:** the above + `src/components/cart/cart-lines.tsx` (`OrderTotals`), `src/components/cart/cart-view.tsx`, `src/components/cart/checkout-form.tsx`; one shared date formatter (next to `formatLkr` in `src/lib/subscriptions/rules.ts`, or a new `src/lib/format.ts`).
- **Approach:** cart: with problems, replace totals with "Fix the items above to see your total"; when stored lines are dropped, show a one-time notice. Dates: one helper with `{ timeZone: "Asia/Colombo", day: "numeric", month: "short", year: "numeric" }` (→ "31 Dec 2026") replacing every bare call. Become-a-vendor: read the live subscription (`src/lib/subscriptions/server.ts`) and show "Your shop is live" vs "choose a plan". Sign-in/up: inside `<Suspense>`, a signed-in user is redirected to `safeCallbackUrl(callbackUrl)` (`src/lib/auth/roles.ts`) or `/`.
- **Migration:** no.
- **Tests:** `src/lib/checkout/rules.test.ts` / cart component tests for the summary state; formatter test (31 Dec → "31 Dec 2026"; a UTC-evening timestamp → next Colombo day); `src/lib/cart/cart.test.ts` for dropped-line reporting.
- **Acceptance:** CART-009 passes (no 0.00 while problems exist; CART-008/CHK-003 still block checkout); VEN-005 shows "31 Dec 2026"; VEN-006 shows live-shop copy for an active vendor; AUTH-008 redirects a signed-in user.
- **Branch:** `fix/T-34-ux-polish`.

### T-35 — Accessibility (P3 · DEF-022 · S)
- **Problem:** `/shop` jumps h1 → h3; no skip link (A11Y-004, A11Y-005).
- **Verified:** `src/app/shop/page.tsx:15` h1, `src/components/storefront/product-card.tsx:49` h3; `<main>` in `src/app/layout.tsx:45` has no id.
- **Files:** `src/app/layout.tsx`, `src/app/shop/page.tsx` or `src/components/storefront/product-browser.tsx`, `product-card.tsx` (optional heading-level prop).
- **Approach:** skip link as the first focusable element (`sr-only focus:not-sr-only`) → `<main id="main" tabIndex={-1}>`; an h2 (visible or `sr-only` "Products") above the grid on `/shop`, category and shop pages, or pass the level to the card. Check home rows keep h2 → h3.
- **Migration:** no.
- **Tests:** a component test for the skip link; heading order checked in the browser on the audit's 9 pages.
- **Acceptance:** A11Y-004 and A11Y-005 pass; A11Y-006 focus ring visible on the skip link.
- **Branch:** `fix/T-35-a11y`.

### T-36 — Docs refresh (P3 · DEF-018 · S, recommended early)
- **Problem:** docs say "no commits yet" / "nothing deployed" (ENV-009).
- **Files:** `CLAUDE.md` (Git & deployment), `PROGRESS.md` (status, current task, deploy blockers), `docs/LAUNCH_CHECKLIST.md` (tick items done: Neon, Vercel, region, cron, env from O-1/O-2).
- **Approach:** facts only — deployed URLs, commits on `main`, Preview isolation state, which env keys are set (names only). Owner confirms each ticked checklist item.
- **Migration:** no. **Tests:** none.
- **Acceptance:** ENV-009 passes: no doc claims "not deployed" or "no commits".
- **Branch:** `fix/T-36-docs-refresh`.

## Traceability
| Defect | Sev | Task(s) | State at plan time (HEAD `2bc8276`) |
|---|---|---|---|
| DEF-001 | HIGH | O-1 | Open — config, not checkable from the repo |
| DEF-002 | HIGH | O-2 | Open — config; `.env.example` keys confirmed |
| DEF-003 | HIGH | T-25 | Open — no rate-limit code in `src/` |
| DEF-004 | MEDIUM | T-26 (+ T-25) | Open — `placeCodOrder` unguarded |
| DEF-005 | MEDIUM | T-24 | Open — `next.config.ts` has no `headers()` |
| DEF-006 | HIGH | T-27, T-28 | Open — no reset/verify code; `VerificationToken` + `emailVerified` exist |
| DEF-007 | — | — | Unused id in the report |
| DEF-008 | MEDIUM | O-1 (protection), T-31 (noindex) | Open — no robots/noindex code |
| DEF-009 | MEDIUM | O-3 | Open — not in `prisma/seed.ts`; entered by hand in prod |
| DEF-010 | MEDIUM | T-30 | Open — unsized absolute fallback img; trace to confirm |
| DEF-011 | MEDIUM | T-23, O-4 | Open — no `.github/` |
| DEF-012 | LOW | T-32 | Open — cascades confirmed in schema |
| DEF-013 | LOW | T-33 | Open — `signImageUpload` uses `requireUser` only |
| DEF-014 | LOW | T-30 | Open — `cdn.21st.dev` URLs at `liquid-sculpture-hero.tsx:1113-1116` |
| DEF-015 | LOW | T-31 | Fixed 2027-01-02 (TASK-004): checked in `src/proxy.ts` |
| DEF-016 | LOW | T-31 | Open — no `robots.ts` / `sitemap.ts` |
| DEF-017 | LOW | T-34 | Fixed 2027-01-02 (TASK-006) |
| DEF-018 | INFO | T-36 | Open — CLAUDE.md, PROGRESS.md stale |
| DEF-019 | LOW | T-34 | Total fixed, verified 2027-01-02 (TASK-077); notice for dropped lines not built (TASK-080) |
| DEF-020 | LOW | T-34 | Open — root cause confirmed (reproduced) |
| DEF-021 | LOW | T-34 | Fixed, verified 2027-01-02 (TASK-077) |
| DEF-022 | LOW | T-35 | Open — confirmed |
| DEF-023 | MEDIUM | T-29 | Open — root cause confirmed |
| §M blocked areas | — | O-5 | Needs O-1 + O-2 |

### Mapping discrepancies (checked against the report)
- All 22 defects in the report's §F register (DEF-001–DEF-006, DEF-008–DEF-023) map to a task above; none is missing.
- **DEF-007** has no entry, test row or description; the report only says "(DEF-007 is unused.)". It is listed here for completeness, not as a defect.
- **DEF-023** is defined in §F, but no §E test row cites it in its Evidence column: RESP-002 and RESP-003 (the failing header checks) link to screenshot files instead. The RESP-002/003 → DEF-023 link is taken from the DEF-023 description (360 px menu off-screen, 768 px overflow).
