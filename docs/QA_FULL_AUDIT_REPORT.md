# acyncravers.lk — Full QA Audit Report

> **Evidence limitation (added 2026-12-01 when this report was copied into the repo):** the `qa-evidence/` folder was not supplied, so these 7 linked files do **not** exist in the repository and their links don't resolve: `CART-001-add-to-cart.jpg`, `CART-002-cart-totals.jpg`, `CART-006-tampered-cart-unavailable-item.jpg`, `CHK-003-stock-limit-blocks-checkout.jpg`, `PDP-001-product-page-no-image.jpg`, `RESP-002-header-menu-clipped-360px.png`, `RESP-003-tablet-768-header.png`. No replacement screenshots were created. The report text below is unchanged from the original.

| | |
|---|---|
| Audit date | 2026-12-01 (Asia/Colombo) |
| Repository | `harshawalisundara97/acyncravers.lk`, branch `main`, HEAD `2bc8276` (verified) |
| Production | https://acyncravers-lk.vercel.app |
| Preview | https://acyncravers-preview.vercel.app |
| Mode | **Read-only** against production (see §B "Safety decision") |
| Auditor | Claude (AI QA agent), on the owner's request |

---

## A. Executive Summary

**Overall assessment.** The codebase is well built for its stage: server-side role guards on every mutating server action, integer-cents money, conditional stock decrements, constant-time PayHere signature checks, httpOnly session cookies, open-redirect protection and XSS-safe rendering all held up under review and in the browser. Every storefront, cart and stock-validation behaviour that could be tested without writing to the database worked correctly.

The problems are almost all **deployment, configuration and operational readiness**, plus a few missing account features. They do not show up in normal browsing, but they block real trading:

1. **Production and Preview share one database** (proved: identical database IDs on both sites). Any preview build, or a migration run from one, acts on live data.
2. **Vendors cannot pay their subscription.** PayHere isn't configured in production, so the card option is hidden and the notify endpoint returns 503. `PLATFORM_BANK_DETAILS` is also unset, so the bank-transfer path tells vendors to "Contact support for our bank details". A new vendor has no self-service way to go live.
3. **No rate limiting anywhere:** sign-in, sign-up, guest checkout, coupon and order lookup. Unauthenticated guest COD orders reserve stock with no throttle or CAPTCHA.
4. **No password reset and no email verification.** A customer who forgets their password is locked out for good: the admin users page is read-only and there's no reset flow.
5. **No security headers** beyond HSTS (no CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`).
6. **Test data is public in production** ("Test Vendor (demo)", `vendor@acyncravers.local`), and the preview site is public and indexable.

**Production readiness:** **READY AFTER CRITICAL FIXES**. Details in §O.

**Recommended next steps:** separate the Preview database (P0). Set `PLATFORM_BANK_DETAILS` and PayHere sandbox keys, then run the launch-checklist smoke test (P0). Add rate limiting and security headers (P1). Add password reset (P1). Then repeat this audit with write access on an isolated database to cover the BLOCKED flows: checkout, admin and registration.

---

## B. Audit Scope

| Item | Covered |
|---|---|
| URLs tested | Production (main target), Preview (environment comparison only) |
| Roles tested in browser | **Vendor** (the browser was already signed in as the demo vendor `vendor@acyncravers.local`), **Guest** (via credential-less requests) |
| Roles not tested in browser | Customer (fresh account), Admin: no test credentials, and the agent may not type passwords |
| Viewports | 360, 390, 768, 1054 (actual window), 1280 (via same-origin iframes at fixed widths) |
| Modules | Storefront, search/filters, PDP, cart, checkout (pre-submit), order tracking, vendor dashboard (read-only), auth guards, API routes, PayHere/cron endpoints, schema, security, performance, accessibility, deployment |
| Tools | Claude in Chrome (navigation, DOM/JS inspection, console/network capture, Performance API), git + grep/awk static review in a fresh clone |
| Not used | Lighthouse/axe (not installed; the rules ban installs), database client (no credentials), Vercel dashboard (no access), unit/E2E suites (need `npm install`) |

### Safety decision (Phase 1)

- Preview and Production share a database (ENV-003). Every write on either site is a production write.
- The audit browser was signed in to the owner's vendor account. Actions there would change the owner's real data.
- **So:** no form submissions, no account creation, no orders, uploads, sign-in or sign-out. The only state changed was the browser's own `localStorage` cart, which was **restored to its original contents** afterwards (verified: 1 line, qty 2, same variant).
- Probes were GET requests, or POSTs that the server rejects before any state change (unsigned PayHere notify, unauthenticated cron).

---

## C. Application Inventory

**Stack (verified in repo):** Next.js 16.4.6 (App Router, Cache Components, `src/proxy.ts`), React 19.3, Prisma 7.10.1 + PostgreSQL (Neon), Auth.js 5.0.0-beta.32 (JWT, credentials + optional Google), Zod 4, Tailwind 4/shadcn, Cloudinary signed uploads, PayHere, Notify.lk SMS, Resend email, Vitest (60 test files), Playwright (1 E2E spec). Vercel region `sin1`, daily cron at 18:30 UTC.

**Roles:** `CUSTOMER`, `VENDOR`, `ADMIN` (`src/lib/auth/roles.ts`). Proxy prefixes: `/admin` → ADMIN, `/vendor` → VENDOR. Each page or action re-checks the role from the database (`requireRole`).

### Routes

| Access | Routes |
|---|---|
| Public | `/`, `/shop`, `/shop/[vendorSlug]`, `/shop/[vendorSlug]/[productSlug]`, `/categories/[slug]`, `/rentals`, `/rentals/[vendorSlug]/[rentalSlug]`, `/events`, `/events/[slug]`, `/cart`, `/checkout` (guest COD allowed), `/orders` (lookup), `/orders/[orderNumber]` (owner / cookie only), `/sign-in`, `/sign-up`, `/forbidden`, `/become-a-vendor` |
| Signed-in (any role) | `/wishlist`, `/bookings`, `/bookings/[bookingNumber]`, vendor application on `/become-a-vendor` |
| Vendor | `/vendor`, `/vendor/products(/new,/[id])`, `/vendor/rentals(/new,/[id])`, `/vendor/orders(/[id])`, `/vendor/bookings(/[id])`, `/vendor/coupons`, `/vendor/subscription` |
| Admin | `/admin`, `/admin/audit`, `/admin/categories`, `/admin/coupons`, `/admin/events(/new,/[id])`, `/admin/orders(/[orderNumber])`, `/admin/plans`, `/admin/products`, `/admin/reviews`, `/admin/subscriptions`, `/admin/users`, `/admin/vendors(/[id])` |
| Dev only | `/dev/upload` (404 in production, verified) |
| API | `GET/POST /api/auth/[...nextauth]`, `POST /api/payhere/notify`, `GET /api/cron/subscriptions` |
| Server actions | 52 exported actions in 15 `"use server"` modules (admin, vendors, auth, orders, rentals, reviews, events, uploads, checkout, products, coupons, bookings, wishlist, subscriptions) |

**External integrations:** Neon Postgres, PayHere (checkout + recurring + Subscription Manager API), Cloudinary, Notify.lk, Resend, Google OAuth (hidden until configured), `cdn.21st.dev` (hero image, hot-linked).

**Database:** 24 Prisma models, 11 migrations (`20261125065538_init` → `20261130033046_rental_bookings`).

---

## D. Test Statistics

| Metric | Count | % of total |
|---|---|---|
| Total test cases | 110 | 100% |
| Passed | 63 | 57.3% |
| Failed | 28 | 25.5% |
| Blocked | 12 | 10.9% |
| Not tested | 7 | 6.4% |
| Pass rate of executed (PASS ÷ (PASS+FAIL)) | 63/91 | 69.2% |

Failed by severity: HIGH 6, MEDIUM 8, LOW 13, INFO 1. No CRITICAL defects were confirmed.

Percentages are of all test cases. BLOCKED and NOT TESTED are **not** counted as passes. "Pass rate of executed" excludes BLOCKED and NOT TESTED.

---

## E. Detailed Test Results

Type: **B** = browser-tested on production, **A** = HTTP/API probe, **S** = static code review, **D** = deployment/config check. Static-only results are marked S and were never upgraded to a browser PASS.

### Environment & deployment

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| ENV-001 | S | Repo state matches brief | `main` @ `2bc8276` | HEAD `2bc8276` "Pin Vercel functions to sin1…" (2026-12-01) | PASS | INFO | `git log` |
| ENV-002 | D | Deployed commit = `2bc8276` | Confirmed from Vercel | No Vercel access; the app exposes no build ID | BLOCKED | — | — |
| ENV-003 | B | Preview uses a separate database | Different data / IDs | Same product, same variant IDs (`cmx4qqnqb0001…`, `cmx4qqnqb0002…`) on both hosts → **shared DB** | FAIL | HIGH | DEF-001 |
| ENV-004 | B | Preview not public / not indexable | Deployment protection or `noindex` | Preview is public; canonical points to the preview host; no robots meta / `X-Robots-Tag` | FAIL | MEDIUM | DEF-008 |
| ENV-005 | A | PayHere configured (sandbox) in production | Card option + notify reachable | `POST /api/payhere/notify` → `503 PayHere not configured` (prod **and** preview); checkout shows COD only | FAIL | HIGH | DEF-002 |
| ENV-006 | A | `CRON_SECRET` set | 401 without bearer (503 means unset) | `GET` → 401 `Unauthorized`; `POST` → 405 | PASS | — | — |
| ENV-007 | B | `PLATFORM_BANK_DETAILS` set | Bank account shown on `/vendor/subscription` | "Contact support for our bank details." | FAIL | HIGH | DEF-002 |
| ENV-008 | S | CI gate before deploy | Workflow running lint/typecheck/tests | No `.github/` directory; Vercel builds straight from `main` | FAIL | MEDIUM | DEF-011 |
| ENV-009 | S | Project docs reflect reality | Docs say deployed | `PROGRESS.md`/`LAUNCH_CHECKLIST.md`: "nothing deployed"; `CLAUDE.md`: "no commits yet" | FAIL | INFO | DEF-018 |
| ENV-010 | S | No secrets committed | `.env.example` placeholders only; none in history | All secret keys empty; no `.env` tracked; `-S` history search clean | PASS | — | — |
| ENV-011 | B | No test data on public production | Real catalogue or empty | "Test Vendor (demo)" + "T shirt" listed publicly; vendor email `vendor@acyncravers.local` | FAIL | MEDIUM | DEF-009 |

### Security & access control

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| SEC-001 | A | Guest → `/admin` | Redirect to `/sign-in?callbackUrl=/admin` | Exactly that (200 after redirect) | PASS | — | — |
| SEC-002 | A | Guest → `/admin/users`, `/admin/orders`, `/admin/vendors` | Redirect to sign-in | Redirected, callback preserved | PASS | — | — |
| SEC-003 | A | Guest → `/vendor`, `/vendor/products`, `/vendor/orders` | Redirect to sign-in | Redirected | PASS | — | — |
| SEC-004 | B | Vendor → `/admin` | `/forbidden` | `/forbidden`, "Access denied" | PASS | — | — |
| SEC-005 | S | Every mutating server action checks role server-side | `requireRole`/`requireUser` or explicit ownership | 44/52 guarded; the 8 unguarded are intentionally public (sign-in/up/out, Google, `trackOrder`, `quoteCart`) or check cookie/owner (`resumeOrderPayment`, `cancelUnpaidOrder` via `canViewOrder`). `placeOrder` allows guests by design | PASS | — | `src/lib/*/actions.ts` |
| SEC-006 | S | Role cannot be raised from the client | Role re-read from DB | JWT `update` ignores client data; guards re-read the role from DB; sign-up forces `CUSTOMER` | PASS | — | `src/auth.ts`, `lib/auth/actions.ts` |
| SEC-007 | S | PayHere notify signature check | md5sig verified, constant time, merchant match | `verifyNotify` requires all fields, checks `merchant_id`, uses `timingSafeEqual`; runs before any state change | PASS | — | `lib/payhere/hash.ts` |
| SEC-008 | A | Forged notify rejected on production | 400 Invalid signature | 503 (PayHere unconfigured), so the signature path is unreachable in prod | BLOCKED | — | ENV-005 |
| SEC-009 | S | Notify amount / duplicate / late-payment handling | Mismatch refused; repeat idempotent | Mismatched amount, second payment and paid-after-cancel are logged and not applied | PASS | — | `lib/checkout/payhere-orders.ts:104-122` |
| SEC-010 | S | Cron auth | Bearer compared in constant time | SHA-256 + `timingSafeEqual` | PASS | — | `lib/subscriptions/cron.ts` |
| SEC-011 | B | Session cookie not readable by JS | httpOnly | `document.cookie` exposes 0 cookies | PASS | — | — |
| SEC-012 | A | HSTS | Present | `max-age=63072000; includeSubDomains; preload` | PASS | — | — |
| SEC-013 | A | CSP / X-Frame-Options / X-Content-Type-Options / Referrer-Policy / Permissions-Policy | Present | All absent; the site loads in an iframe (used for this audit's viewport tests) | FAIL | MEDIUM | DEF-005 |
| SEC-014 | S | Brute-force protection on sign-in / sign-up | Rate limit or lockout | None in the codebase (no rate-limit code anywhere) | FAIL | HIGH | DEF-003 |
| SEC-015 | S | Abuse protection on guest checkout | Throttle / CAPTCHA | None; each guest COD order decrements stock with no limit | FAIL | MEDIUM | DEF-004 |
| SEC-016 | S | Order lookup (order no. + phone) brute force | Throttled | Not throttled; uniform error message (good) | FAIL | LOW | DEF-003 |
| SEC-017 | S | Open redirect on `callbackUrl` | Only same-origin relative paths | `safeCallbackUrl` rejects absolute, `//` and `/\` (browser not exercised: needs sign-in) | PASS | — | `lib/auth/roles.ts` |
| SEC-018 | B | Reflected XSS in `?q=` | Escaped | Payload `<img src=x onerror=…>` echoed as input text only; no element injected, no execution | PASS | — | — |
| SEC-019 | A | Dev-only route hidden | `/dev/upload` 404 | 404 | PASS | — | — |
| SEC-020 | S | No secrets in client config | Only `NEXT_PUBLIC_SITE_URL` public | Confirmed | PASS | — | — |
| SEC-021 | S | Upload signing scoped | Folder limited to the role's purpose; size enforced by Cloudinary | Any signed-in user can get signatures for any folder (`events`, `products`…); byte limit only checked from client-sent size (listing save still verifies ownership + signature) | FAIL | LOW | DEF-013 |
| SEC-022 | S | Guest order page access | Owner or placing browser only | `canViewOrder` (customer id or httpOnly cookie of order cuids) | PASS | — | `lib/checkout/recent-orders.ts` |

### Authentication & account

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| AUTH-001 | B | Sign-in page renders, labelled fields | Email, password, submit | As expected | PASS | — | — |
| AUTH-002 | A | Sign-up page renders | 200 | 200 "Create account" | PASS | — | — |
| AUTH-003 | — | Registration: valid / invalid email / weak / duplicate | — | Would create production accounts in the shared DB | BLOCKED | — | §M |
| AUTH-004 | — | Login with invalid credentials | — | The agent may not type passwords, and this is a production auth endpoint | BLOCKED | — | §M |
| AUTH-005 | — | Logout and session persistence | — | Would sign the owner out | BLOCKED | — | §M |
| AUTH-006 | S | Password reset | Forgot-password flow | **Not implemented** (no route, action or copy); admin users page is read-only | FAIL | HIGH | DEF-006 |
| AUTH-007 | S | Email verification | New emails verified | Not implemented; anyone can register any address | FAIL | MEDIUM | DEF-006 |
| AUTH-008 | B | Signed-in user opens `/sign-in` | Redirect to home / account | Sign-in form shown to a signed-in user | FAIL | LOW | DEF-017 |
| AUTH-009 | — | Session expiry | — | Can't wait out a JWT lifetime in this audit | NOT TESTED | — | — |

### Storefront

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| SHOP-001 | B | Home loads cleanly | No console errors, no broken images | 0 console errors, 0 failed requests (46), 0 broken images | PASS | — | — |
| SHOP-002 | B | Home Featured empty state | Friendly message | "Featured picks from our vendors are coming soon." | PASS | — | — |
| SHOP-003 | B | `/shop` lists visible products | Live products | 1 product (demo) | PASS | — | — |
| SHOP-004 | A | Search `q=shirt` | Matching product | "1 product" | PASS | — | — |
| SHOP-005 | B | Search with no match | Empty state + clear | "No products found … Clear filters" | PASS | — | — |
| SHOP-006 | B | Price filter `min=3000` / `max=3000` | 0 / 1 (price 2,750) | 0 / 1 | PASS | — | — |
| SHOP-007 | A | Invalid filter params `min=abc&max=-5` | Ignored, no error | 200, 1 product | PASS | — | — |
| SHOP-008 | A | Category filter `t-shirts`, `/categories/t-shirts` | Product listed | 1 product | PASS | — | — |
| SHOP-009 | B | `page=999`, `page=-1` | Clamped | Shows the last/first page, 1 product | PASS | — | — |
| SHOP-010 | A | 3,000-character query | No error | 200 | PASS | — | — |
| SHOP-011 | B | Product page: variants, price, stock, SEO | Correct | 2 variants, LKR 2,750.00, "In stock", canonical + Product JSON-LD | PASS | — | [PDP-001](qa-evidence/PDP-001-product-page-no-image.jpg) |
| SHOP-012 | B | Vendor cannot review own product | Blocked | "You can't review your own product." | PASS | — | — |
| SHOP-013 | A | Shop page `/shop/test-vendor` | Shop + products | 200, 1 product | PASS | — | — |
| SHOP-014 | B | Rentals and Events empty states | Messages | "No rentals listed yet…", "No upcoming events yet…" | PASS | — | — |
| SHOP-015 | A | Unknown category / shop / product / event | HTTP 404 | Not-found UI with **HTTP 200** (soft 404; documented known issue) | FAIL | LOW | DEF-015 |
| SHOP-016 | A | Unknown route | 404 | 404 | PASS | — | — |
| SHOP-017 | A | `robots.txt`, `sitemap.xml` | Present | Both 404 | FAIL | LOW | DEF-016 |

### Cart

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| CART-001 | B | Add L/White × 2 | New line, header count +2 | New line qty 2, header "Cart, 4 items", "Added to cart · View cart" | PASS | — | [CART-001](qa-evidence/CART-001-add-to-cart.jpg) |
| CART-002 | B | Cart totals | 4 × 2,750 = 11,000 | LKR 11,000.00 per shop and total | PASS | — | [CART-002](qa-evidence/CART-002-cart-totals.jpg) |
| CART-003 | B | Increase quantity | 3 × 2,750 = 8,250; total 13,750 | Exactly that | PASS | — | — |
| CART-004 | B | Remove a line | Only that line removed | L/White removed, M/Black kept, total 5,500 | PASS | — | — |
| CART-005 | B | Persistence across reload/navigation | Kept | Kept (`localStorage acr-cart-v1`) | PASS | — | — |
| CART-006 | B | Tampered: unknown variant id | Flagged, checkout disabled | "An item is no longer available. Remove"; Checkout disabled | PASS | — | [CART-006](qa-evidence/CART-006-tampered-cart-unavailable-item.jpg) |
| CART-007 | B | Tampered: qty 999 / -3 / 25 | Rejected server-side | Invalid lines dropped by the client parser; never priced | PASS | INFO | Silent drop, see DEF-019 |
| CART-008 | B | Quantity above stock (20 vs 10) | Warning + fix, checkout blocked | "Only 10 of T shirt left. Change to 10"; Place order disabled | PASS | — | [CHK-003](qa-evidence/CHK-003-stock-limit-blocks-checkout.jpg) |
| CART-009 | B | Summary while a line has a problem | Show item value or hide totals | Subtotal/Total show **LKR 0.00** | FAIL | LOW | DEF-019 |
| CART-010 | — | Cart in two tabs | — | Not exercised | NOT TESTED | — | — |

### Checkout, orders & payments

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| CHK-001 | B | Checkout form | Required fields, autocomplete, 25 districts | name*/phone*/line1*/city*/district*, email optional, `autocomplete` set, 25 districts | PASS | — | — |
| CHK-002 | B | Payment options match config | COD only without PayHere keys | COD only | PASS | — | — |
| CHK-003 | B | Problems block checkout | Place order disabled | Disabled | PASS | — | [CHK-003](qa-evidence/CHK-003-stock-limit-blocks-checkout.jpg) |
| CHK-004 | — | Place COD order, validation errors, duplicate submit, confirmation | — | Would create a real order, decrement live stock and send notifications (shared DB) | BLOCKED | — | §M |
| CHK-005 | — | Coupon apply | — | No known test coupon; not submitted | NOT TESTED | — | — |
| CHK-006 | — | Monetary rules (coupon split, rounding) | — | The 575 unit tests could not run (`npm install` is banned) | BLOCKED | — | §M |
| CHK-007 | B | `/orders` lookup form; unknown order URL | Form; 404 UI | Form present; "404 This page could not be found." | PASS | — | — |
| CHK-008 | — | Track order by number + phone | — | Form submission not performed | NOT TESTED | — | — |
| PAY-001 | — | PayHere sandbox payment end to end | — | PayHere unconfigured in prod (ENV-005) | BLOCKED | — | — |
| PAY-002 | S | Checkout hash formula | Server-side only | `checkoutHash` server-only; secret never sent to the client | PASS | — | `lib/payhere/hash.ts` |

### Vendor (read-only)

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| VEN-001 | B | Dashboard | Plan, usage, links | "Basic plan · paid until 12/31/2026", "1 of 20 used", 6 links | PASS | — | — |
| VEN-002 | B | Products list | Own products, slot info | T shirt, 20 in stock, 2 variants, ACTIVE, featured slots 0/0 | PASS | — | — |
| VEN-003 | B | Orders empty state + tabs | Tabs with counts | All (0) … Cancelled (0), "No orders yet." | PASS | — | — |
| VEN-004 | B | Subscription renewal info | Bank details or card | Bank details missing (ENV-007) | FAIL | HIGH | DEF-002 |
| VEN-005 | B | Date format for Sri Lankan users | DD/MM/YYYY or "31 Dec 2026" | `12/31/2026` (US order) | FAIL | LOW | DEF-020 |
| VEN-006 | B | `/become-a-vendor` copy for a live vendor | Reflects active plan | "Next, choose a plan to start selling" although Basic is active | FAIL | LOW | DEF-021 |
| VEN-007 | S | Vendor can act only on own orders | Ownership in query | `vendor: { userId: user.id }` in every lookup; conditional status update | PASS | — | `lib/orders/actions.ts` |
| VEN-008 | — | Create/edit/archive product, coupons, slip upload, rentals, bookings | — | Writes to production | BLOCKED | — | §M |

### Admin

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| ADM-001 | — | Admin login and all admin modules (dashboard, vendors, plans, subscriptions, products, categories, orders, coupons, reviews, events, users, audit) | — | No admin test account; the agent may not type passwords; actions would write to prod | BLOCKED | — | §M |

### Responsive UI

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| RESP-001 | B | 390 px, 18 pages (public + vendor) | No horizontal scroll | None | PASS | — | — |
| RESP-002 | B | 360 px, signed-in header | All controls visible | Header needs ~378 px: the **menu button is pushed off-screen**, page scrolls sideways ~18 px on all 10 pages tested | FAIL | MEDIUM | [RESP-002](qa-evidence/RESP-002-header-menu-clipped-360px.png) |
| RESP-003 | B | 768 px | No horizontal scroll | Document 790 px wide (+22 px) on 7/7 pages; header is visually intact, an off-canvas header element causes it | FAIL | LOW | [RESP-003](qa-evidence/RESP-003-tablet-768-header.png) |
| RESP-004 | B | 1054 px (real window) and 1280 px | No overflow | None | PASS | — | — |
| RESP-005 | — | 1440 px, and every width signed out | — | Window can't be resized from the side panel; can't sign out | NOT TESTED | — | — |

### Performance (measured, warm cache, desktop, Chrome Performance API)

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| PERF-001 | B | Server response | TTFB < 800 ms | Home 78 ms, PDP 70 ms; DCL 281 / 224 ms | PASS | — | — |
| PERF-002 | B | Home CLS | < 0.1 | **0.467 and 0.458** (two loads); one shift at ~209 ms from hero `IMG.sh-fallback` | FAIL | MEDIUM | DEF-010 |
| PERF-003 | B | PDP CLS / LCP | < 0.1 / < 2.5 s | 0.017 / 132 ms | PASS | — | — |
| PERF-004 | S | Critical assets self-hosted | Own domain / Cloudinary | Hero image hot-linked from `cdn.21st.dev` | FAIL | LOW | DEF-014 |
| PERF-005 | — | Cold-cache bundle size, mobile throttling | — | Assets were cached (transfer size 0); no Lighthouse | NOT TESTED | — | — |

### Accessibility (automated DOM checks on 9 pages + manual keyboard)

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| A11Y-001 | B | Form controls have labels | All | All labelled (label or aria-label) | PASS | — | — |
| A11Y-002 | B | Buttons/links have names | All | All named | PASS | — | — |
| A11Y-003 | B | One `h1`, `lang`, `<main>` | Yes | Yes (`lang=en`) | PASS | — | — |
| A11Y-004 | B | Heading order | No skipped levels | `/shop`: h1 → h3 (product cards) | FAIL | LOW | DEF-022 |
| A11Y-005 | B | Skip-to-content link | Present | Absent on all pages | FAIL | LOW | DEF-022 |
| A11Y-006 | B | Visible keyboard focus | Visible ring | `:focus-visible` outline shown on header links | PASS | — | — |
| A11Y-007 | — | Colour contrast, screen reader, modal focus trap | — | No contrast/axe tool installed | NOT TESTED | — | — |

### Database & data integrity

| ID | Type | Scenario | Expected | Actual | Status | Severity | Evidence |
|---|---|---|---|---|---|---|---|
| DB-001 | S | Money as integer cents; orders survive customer/product deletion | Yes | `Int` cents throughout; `Order.customer`, `OrderItem.product/variant` use `SetNull` | PASS | — | `prisma/schema.prisma` |
| DB-002 | S | Financial records survive account/shop deletion | Kept or soft-deleted | `RentalBooking` cascades on customer, vendor and rental deletion (deposit/PayHere refs lost); `Review` cascades too | FAIL | LOW | DEF-012 |
| DB-003 | S | Stock can't go negative at DB level | CHECK constraint | App-level conditional decrement only (sound); no DB constraint | PASS | INFO | — |
| DB-004 | — | Read-only SQL integrity checks (orphans, duplicates, status transitions) | — | No database credentials | BLOCKED | — | §M |
| QA-001 | — | Run existing lint / typecheck / unit / E2E | — | Needs `npm install` (banned for this audit) | BLOCKED | — | §M |

---

## F. Defect Register

| ID | Title | Module | Sev | Env | Status of root cause |
|---|---|---|---|---|---|
| DEF-001 | Production and Preview share one database | Deployment | HIGH | Prod + Preview | Verified |
| DEF-002 | Vendors have no way to pay a subscription (PayHere unconfigured + bank details unset) | Subscriptions / config | HIGH | Prod | Verified (config) |
| DEF-003 | No rate limiting on auth, order lookup or coupon | Security | HIGH | All | Verified (static) |
| DEF-004 | Unthrottled guest COD orders can lock up stock | Checkout | MEDIUM | All | Verified (static) |
| DEF-005 | Missing security headers (CSP, frame, nosniff, referrer) | Security | MEDIUM | Prod | Verified |
| DEF-006 | No password reset; no email verification | Auth | HIGH | All | Verified (static) |
| DEF-008 | Preview site public and indexable | Deployment | MEDIUM | Preview | Verified |
| DEF-009 | Demo/test data visible on production | Data | MEDIUM | Prod | Verified |
| DEF-010 | Home page CLS ≈ 0.46 | Performance | MEDIUM | Prod | Source element verified |
| DEF-011 | No CI gate before Vercel deploys | Process | MEDIUM | Repo | Verified |
| DEF-012 | Rental bookings/reviews cascade-deleted with user/vendor | Data model | LOW | All | Verified (schema) |
| DEF-013 | Upload signatures not scoped by role/folder; no server-enforced byte limit | Uploads | LOW | All | Verified (static) |
| DEF-014 | Hero image hot-linked from third-party CDN | Performance | LOW | Prod | Verified |
| DEF-015 | Not-found pages return HTTP 200 | SEO | LOW | Prod | Known (PROGRESS.md) |
| DEF-016 | No `robots.txt` / `sitemap.xml` | SEO | LOW | Prod | Verified |
| DEF-017 | `/sign-in` shown to signed-in users | Auth UX | LOW | Prod | Verified |
| DEF-018 | Project docs out of date (say "not deployed") | Docs | INFO | Repo | Verified |
| DEF-019 | Cart summary shows LKR 0.00 while a line has a problem; tampered lines dropped silently | Cart UX | LOW | Prod | Not verified |
| DEF-020 | Dates in US format (`12/31/2026`) | Vendor UX | LOW | Prod | Not verified |
| DEF-021 | Stale "choose a plan" copy for active vendors | Vendor UX | LOW | Prod | Not verified |
| DEF-022 | Heading skip on `/shop`; no skip link | Accessibility | LOW | Prod | Verified |
| DEF-023 | Header overflows at 360 px (menu off-screen) and 768 px | Responsive | MEDIUM | Prod | Not verified (CSS) |

(DEF-007 is unused.)

### DEF-001 — Production and Preview share one database · HIGH
- **URL:** both hosts, e.g. `/shop/test-vendor/t-shirt`
- **Steps:** open the product on each host and compare the variant radio values.
- **Expected:** separate databases (`LAUNCH_CHECKLIST.md` §2: "Preview gets its own DB branch or stays off").
- **Actual:** identical cuid IDs (`cmx4qqnqb000107l0cp6ducxr`, `cmx4qqnqb000207l01izqsx9v`) and identical catalogue.
- **Impact:** anything done on preview (testing, a half-finished branch, QA scripts, a migration run against the preview URL) changes live orders, stock and vendors. It also blocked most of this audit's write tests.
- **Suggested fix:** create a Neon branch for Preview and set `DATABASE_URL` per environment in Vercel. Or turn Preview deployments off until one exists.

### DEF-002 — Vendors cannot pay a subscription · HIGH
- **URL:** `/vendor/subscription`, `POST /api/payhere/notify`
- **Actual:** no card option; notify returns `503 PayHere not configured`; the bank-transfer box says "Contact support for our bank details."
- **Expected:** at least one working payment path, per launch checklist §2.
- **Impact:** new vendors can't get a live plan without manual support, so the marketplace can't onboard sellers. This also contradicts the brief ("PayHere is configured for sandbox mode").
- **Fix:** set `PLATFORM_BANK_DETAILS`. Set `PAYHERE_MERCHANT_ID/SECRET` (sandbox) and `PAYHERE_MODE=sandbox` for Production, and confirm the PayHere domain approval for the vercel.app host. Then run checklist §5.

### DEF-003 — No rate limiting · HIGH
- **Where:** `signInWithPassword`, `signUpWithPassword`, `trackOrder`, `quoteCart`/coupon, `placeOrder` (repo-wide grep finds no rate-limit code).
- **Impact:** credential stuffing and password guessing against customer, vendor and **admin** accounts. Coupon-code enumeration. Order-number + phone guessing (each attempt costs nothing).
- **Fix:** per-IP and per-account limits (e.g. Upstash Ratelimit or Vercel WAF rate-limit rules) on these actions; lockout or backoff after N failed sign-ins.
- **Not exploited** during the audit.

### DEF-004 — Guest COD orders can lock up stock · MEDIUM
- **Where:** `placeCodOrder` decrements stock as soon as a guest places a COD order. No auth, CAPTCHA or throttle.
- **Impact:** a script can "buy out" a vendor's stock with fake addresses. The vendor must cancel each order by hand to restore stock.
- **Fix:** rate limit plus CAPTCHA/Turnstile on guest checkout; cap open COD orders per phone number.

### DEF-005 — Missing security headers · MEDIUM
- **Actual:** only HSTS is set. No CSP, `X-Frame-Options`/`frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`. The site renders inside an iframe.
- **Impact:** clickjacking of vendor/admin actions; weaker defence in depth against XSS.
- **Fix:** `headers()` in `next.config.ts` (or `vercel.json`) with `frame-ancestors 'none'`, `nosniff`, `strict-origin-when-cross-origin`, and a CSP that allows Cloudinary, PayHere and the fonts.

### DEF-006 — No password reset; no email verification · HIGH
- **Actual:** no forgot-password route, action or link. Sign-up accepts any email without verification. `/admin/users` is read-only.
- **Impact:** a locked-out customer or vendor can't recover their account, and nobody can recover it for them. Accounts can be registered under other people's addresses.
- **Fix:** token-based reset via Resend (Auth.js `VerificationToken` already exists in the schema); verify email before vendor applications.

### DEF-008 — Preview public and indexable · MEDIUM
- Canonical points to `acyncravers-preview.vercel.app`; no `noindex`. Search engines can index a duplicate site that writes to the production DB (DEF-001).
- **Fix:** enable Vercel Deployment Protection for Preview, or send `X-Robots-Tag: noindex` on non-production builds.

### DEF-009 — Test data on production · MEDIUM
- "Test Vendor (demo)", product "T shirt" (no images, "best quality t shirt") is public and listed under New arrivals. Vendor email `vendor@acyncravers.local`.
- **Fix:** archive or hide it before launch, or keep demo data only in the preview DB once separated.

### DEF-010 — Home CLS ≈ 0.46 · MEDIUM
- Measured twice (0.467, 0.458). One shift at ~209 ms; source node `IMG.sh-fallback` in the hero (`liquid-sculpture-hero.tsx`).
- **Fix:** give the hero/fallback image fixed dimensions or `aspect-ratio`, and reserve its box before the sculpture loads.

### DEF-011 — No CI gate · MEDIUM
- No `.github/workflows`. Vercel deploys `main` directly, so the 575 unit tests and the E2E only run if someone runs them locally.
- **Fix:** a GitHub Actions workflow for lint, typecheck, `vitest` and build on PRs, plus branch protection on `main`.

### DEF-012 — Financial records cascade-deleted · LOW
- `RentalBooking` → customer/vendor/rentalItem use `onDelete: Cascade`, so deleting an account or shop deletes deposit records with PayHere refs. There's no delete UI today, so this is latent.
- **Fix:** use `Restrict`/`SetNull` plus snapshots, as `Order` already does.

### DEF-013 — Upload signing not scoped · LOW
- `signImageUpload` lets any signed-in user sign uploads into any folder (e.g. `events`, `products`). Size is validated only from the client-reported `size`. Saving a listing still verifies ownership and signature, so this is storage abuse, not data tampering.
- **Fix:** map folder → required role; add an upload preset or eager limit for bytes.

### DEF-014 — Hero image from `cdn.21st.dev` · LOW
- Uptime and licence depend on a third party. Self-host it or move it to Cloudinary.

### DEF-015 — Soft 404s · LOW
- `/categories/does-not-exist`, `/shop/nope-vendor`, `/shop/test-vendor/nope`, `/events/nope` → HTTP 200 with not-found UI (`noindex`). Known Cache-Components limitation per PROGRESS.md.

### DEF-016 — No robots.txt / sitemap.xml · LOW
- Add `app/robots.ts` and `app/sitemap.ts`. Make robots disallow on preview.

### DEF-017 — Sign-in page for signed-in users · LOW
- Redirect authenticated users from `/sign-in` and `/sign-up` to `/` or to the callback URL.

### DEF-018 — Stale docs · INFO
- `CLAUDE.md` ("no commits yet"), `PROGRESS.md` and `LAUNCH_CHECKLIST.md` ("Nothing here is done yet") don't reflect the live deploy, so the next session starts from wrong assumptions.

### DEF-019 — Cart summary 0.00 / silent drops · LOW
- With one problem line, Subtotal/Total read LKR 0.00 ([CHK-003](qa-evidence/CHK-003-stock-limit-blocks-checkout.jpg)). Lines with out-of-range quantity in storage vanish with no message.
- **Fix:** show the line value with a warning, or replace totals with "Fix the items above".

### DEF-020 — US date format · LOW
- "paid until 12/31/2026" on `/vendor`. Use `en-LK`/`en-GB` or an explicit `d MMM yyyy` format.

### DEF-021 — Stale become-a-vendor copy · LOW
- An approved vendor with an active Basic plan still sees "Next, choose a plan to start selling."

### DEF-022 — Accessibility gaps · LOW
- `/shop` jumps from h1 to h3 (product titles). No skip link on any page.

### DEF-023 — Header overflow · MEDIUM
- Signed-in at 360 px the header (logo + "My shop" + "Sign out" + cart + menu) needs ~378 px. The hamburger is off-screen ([evidence](qa-evidence/RESP-002-header-menu-clipped-360px.png)), so on small Android phones the menu with Shop, Rentals, Events and Wishlist can't be reached. At 768 px the document is 22 px too wide. PROGRESS.md already records a "+3px pre-existing header" issue; it is bigger when signed in.
- **Fix:** move account links into the mobile menu below `sm`; `min-w-0`/`truncate` on the logo.

---

## G. Security Findings

**Confirmed (tested or verified in code):**
- HIGH: no rate limiting or brute-force protection (DEF-003).
- HIGH: no password reset or email verification (DEF-006).
- HIGH: shared Prod/Preview DB, with Preview public (DEF-001, DEF-008).
- MEDIUM: missing CSP, clickjacking and nosniff headers (DEF-005).
- MEDIUM: guest checkout can be abused to lock up stock (DEF-004).
- LOW: upload signing not scoped by role (DEF-013).

**Verified strong points:** server-side role checks on all protected actions; JWT role refresh ignores client input; httpOnly session cookie; constant-time PayHere and cron secret comparison; amount checks on notify; open-redirect guard; reflected-XSS payload neutralised; no secrets in the repo or client; `/dev/upload` disabled in prod; order pages limited to owner or placing browser; vendor actions scoped to the vendor's own records.

**Potential risks (not verified):**
- PayHere's notify URL comes from `NEXT_PUBLIC_SITE_URL`. With a shared DB, a preview build configured with keys would take real payment callbacks into prod data.
- The public GitHub repo exposes detailed internal docs (`PROGRESS.md`); harmless today, but review before launch.
- Auth.js is a beta (`5.0.0-beta.32`); watch its advisories.

## H. Performance Findings
See PERF-001…005. Measured (warm cache, ~1054 px desktop): TTFB 70–78 ms, DCL 224–281 ms, PDP LCP 132 ms, **home CLS 0.46** (poor), PDP CLS 0.017. The home page prefetches every header route and some are requested twice (46 requests on load), a Next.js prefetch behaviour; INFO only. Cold-cache, throttled-mobile and Lighthouse figures were **not** measured.

## I. Accessibility Findings
Confirmed: heading skip on `/shop`, no skip link (DEF-022). Passed: labels, accessible names, single h1, `lang`, visible focus. Not tested: contrast (dark neon theme on `#0a0a14`-style backgrounds deserves an axe/contrast pass), screen-reader flow, focus trap in the mobile menu.

## J. Responsive UI Findings
| Width | Result |
|---|---|
| 360 | FAIL: signed-in header pushes the menu button off-screen (DEF-023) |
| 390 | PASS (18 pages) |
| 768 | FAIL (LOW): 22 px horizontal scroll from a header element |
| 1054 / 1280 | PASS |
| 1440 | Not tested |
Signed-out layouts weren't checked because the agent couldn't sign out.

## K. Database and API Findings
- API: `POST /api/payhere/notify` → 503 on prod and preview (unconfigured), `GET` → 405. `GET /api/cron/subscriptions` → 401, `POST` → 405. Auth endpoints not probed (responses carry session/CSRF data).
- Schema: 24 models, 11 migrations, integer cents, sensible `SetNull` on order history; cascade risk on bookings and reviews (DEF-012); no DB-level CHECKs (app enforces them).
- No live SQL was run (no credentials). Data observed in the UI: 1 vendor, 1 product with 2 variants (10 + 10 stock), 0 orders for that vendor, 0 rentals, 0 published events, 6 top-level categories.

## L. Deployment and Configuration Findings
| Item | Finding |
|---|---|
| Vercel config | `vercel.json`: region `sin1`, cron daily 18:30 UTC (00:00 LK). Cron auth works (401). |
| Git integration | Repo at `2bc8276`; can't confirm Vercel's deployed commit or Git link (no dashboard access). No CI workflows. |
| Env completeness | `CRON_SECRET` ✓. `PAYHERE_MERCHANT_ID/SECRET` ✗. `PLATFORM_BANK_DETAILS` ✗. Cloudinary: unknown (product has no images; uploads not attempted). Notifications mode: unknown (no notify-triggering action taken). Google OAuth: off (no Google button). |
| DB separation | ✗ shared (DEF-001) |
| Domain | Canonical URLs use `acyncravers-lk.vercel.app`; `acyncravers.lk` not connected yet (checklist §3 open). |
| Preview | Public, indexable (DEF-008) |
| Launch checklist | §0 manual checks, §3 domain, §4 PayHere callbacks and §5 smoke test still open |

## M. Blocked and Untested Scenarios
| Area | Why |
|---|---|
| Registration, sign-in errors, logout, session expiry (AUTH-003/004/005/009) | Would create prod accounts in the shared DB; the agent may not type passwords; would sign the owner out |
| Placing orders, validation errors, duplicate submit, coupon, order confirmation, order tracking submit (CHK-004/005/008) | Writes to the live DB, decrements stock, sends SMS/email |
| PayHere sandbox end to end, signature rejection on prod (PAY-001, SEC-008) | PayHere not configured in prod |
| All vendor write flows: products, rentals, coupons, slips, order status, bookings (VEN-008) | Owner's real vendor account on the live DB |
| Entire admin area (ADM-001) | No admin test credentials; writes to prod |
| Wishlist add/remove, reviews | Writes |
| Image uploads (Cloudinary) | Writes; config unknown |
| SQL integrity checks (DB-004) | No DB credentials |
| Unit, E2E, lint and typecheck runs (QA-001, CHK-006) | Need `npm install` (banned) |
| 1440 px, signed-out responsive, colour contrast, screen reader, cold-cache performance | Tooling or session limits |
| Deployed commit (ENV-002) | No Vercel access |

**To unblock:** give Preview its own Neon branch with seeded test accounts (customer, vendor, admin) and PayHere sandbox keys. Then re-run CHK/AUTH/VEN/ADM/PAY against Preview, with the owner signing in, or with dev-only test credentials on a `staging`/`.test` host.

## N. Prioritized Recommendations
**P0 — fix immediately**
1. Separate the Preview DB or disable Preview (DEF-001); add Preview protection and noindex (DEF-008).
2. Give vendors a working payment path: `PLATFORM_BANK_DETAILS`, PayHere sandbox keys, domain approval (DEF-002).

**P1 — before public launch**
3. Rate limiting and sign-in lockout (DEF-003); guest checkout throttle or CAPTCHA (DEF-004).
4. Password reset and email verification (DEF-006).
5. Security headers and CSP (DEF-005).
6. Remove or hide demo data (DEF-009).
7. Fix the 360 px header so the menu is reachable (DEF-023).
8. CI workflow and branch protection (DEF-011).
9. Run the launch checklist §5 smoke test on an isolated DB, then repeat the BLOCKED parts of this audit.

**P2 — soon**
10. Home CLS (DEF-010); self-host the hero image (DEF-014).
11. robots/sitemap, real 404 status (DEF-016, DEF-015).
12. Booking/review cascade rules (DEF-012); scope upload signing (DEF-013).

**P3 — improvements**
13. Date formatting, stale copy, cart 0.00 summary, sign-in redirect (DEF-017/019/020/021).
14. Skip link and heading order (DEF-022); a contrast audit.
15. Update CLAUDE.md, PROGRESS.md and the launch checklist (DEF-018).

## O. Final Production Readiness Assessment

**READY AFTER CRITICAL FIXES**

- **For:** every customer-facing read path tested (browse, search, filter, PDP, cart, stock checks, checkout pre-validation) worked with zero console errors. Authorization held for guest and vendor roles. Payment and cron code is defensively written.
- **Against public launch today:** the shared Prod/Preview database (DEF-001) and the missing vendor payment path (DEF-002) are blockers. No rate limiting or account recovery (DEF-003, DEF-006) is not acceptable for a public marketplace holding vendor and admin accounts. Order placement, admin moderation and payments have **not** been verified on the deployed system at all (BLOCKED), so they can't count as passing.
- Once the P0/P1 items are fixed and the BLOCKED flows pass on an isolated database, a **controlled beta** is reasonable.

---

*Confirmation: no application source code, configuration, environment variables or production data were changed. The only repository changes are this report and `docs/qa-evidence/`. Nothing was committed or pushed. The only state altered during testing was the audit browser's local cart, which was restored.*
