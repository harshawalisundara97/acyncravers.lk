# acyncravers.lk — Implementation Plan

> Each task fits one fresh conversation; split anything larger (`T-06a`, `T-06b`).
> Product decisions and data model: [REQUIREMENTS.md](REQUIREMENTS.md).
> **Since 2027-01-01 the queue is [TASK.md](../TASK.md).** This file keeps the scope, criteria and results of the `T-` and `MP-` tasks; don't add new tasks here. "Uncommitted", "not merged" and branch notes below are from when each task was written: all of it is on `main` now.

## Task list
| ID | Task | Depends on | Size | Status |
|---|---|---|---|---|
| T-01 | Project setup + dark neon theme | — | M | ☑ uncommitted |
| T-02 | Database schema (Phase 1) + seed | T-01 | M | ☑ uncommitted |
| T-03 | Auth + role guards | T-02 | M | ☑ uncommitted |
| T-04 | Image upload | T-01 | S | ◐ |
| T-05 | Vendor application + admin review | T-03, T-04 | M | ◐ |
| T-06 | Plans + bank-slip subscriptions + expiry | T-05 | M | ◐ |
| T-07 | PayHere recurring subscriptions | T-06 | M | ◐ |
| T-08 | Vendor product management | T-06 | M | ◐ |
| T-09 | Storefront pages | T-08 | M | ☑ uncommitted |
| T-10 | Cart + checkout (COD, guest, split) | T-09 | M | ☑ |
| T-11 | PayHere order checkout | T-10, T-07 | M | ◐ |
| T-12 | Vendor order handling + tracking | T-10 | S | ☑ uncommitted |
| T-13 | SMS + email notifications | T-12, T-06 | M | ☑ uncommitted |
| T-14 | Admin panel | T-06, T-10 | M | ☑ uncommitted |
| T-15 | Phase 1 E2E test + launch prep | T-11–T-14 | M | ☑ |
| T-16 | Reviews & ratings | T-10 | S | ☑ |
| T-17 | Wishlist | T-09 | S | ☑ |
| T-18 | Coupons | T-10 | M | ☑ |
| T-19 | Featured product slots | T-08 | S | ☑ |
| T-20 | Rental listings | T-08 | M | ◐ |
| T-21 | Rental booking requests + deposit | T-20, T-11, T-13 | M | ◐ uncommitted (PayHere sandbox unverified) |
| T-22 | Event listings (admin) | T-14 | S | ◐ |
| T-37 | COD-first launch: delivery fees, commission, cash records, ledger, cancellations, returns, reports; card payments locked | T-12, T-14, T-18 | L | ☑ on branch, awaiting review |
| T-38 | PayHere marketplace payments | T-37, PayHere's written answers, owner | L | ⛔ |
| T-25 | Limits on sign-in, sign-up, order lookup, coupon tries and guest orders | T-37 | M | ☑ on branch, awaiting review |
| T-26 | At most 3 open guest cash orders per phone | T-25 | S | ☑ on branch, awaiting review |
| T-39 | Lost & Found | T-13, T-14, T-22 | M | ◐ merged into `main` (real photo upload unverified) |
| T-23 | CI: GitHub Actions (lint, typecheck, vitest, build) | — | S | ☑ on `main` |
| T-24 | Security headers + CSP | owner D4 | S | ◐ on `main` (content policy report-only; PayHere and real upload unverified) |
| T-27 | Password reset | T-25 | M | ☑ on `main` |
| T-28 | Email verification | T-27, owner D3 | M | ☐ |
| T-29 | Mobile header (360 px menu, 768 px overflow) | — | S | ☑ on `main` |
| T-30 | Home CLS + self-hosted hero image | owner D6 | S | ☐ |
| T-31 | SEO: robots, sitemap, noindex off-production, soft 404 | — | M | ☑ 2027-01-02 (soft 404: TASK-004) |
| T-32 | Booking/review cascade rules (migration) | owner D5 | M | ☐ |
| T-33 | Upload signing scoped by role/folder + byte limit | — | S | ◐ on `main` (real Cloudinary unverified) |
| T-34 | UX polish: cart summary, dates, vendor copy, sign-in redirect | — | S | ◐ built 2027-01-01 (sign-in redirect left) |
| T-35 | Accessibility: skip link + heading order | — | S | ◐ built 2027-01-01 |
| T-36 | Docs refresh (CLAUDE.md, PROGRESS.md, LAUNCH_CHECKLIST.md) | owner O-1, O-2 | S | ☐ |
| MP-03 | Suspend a shop, hide a rental | — | M | ☑ on `main` |
| MP-02 | Shop contact buttons and Help page | — | S | ☑ on `main`; needs `HELP_WHATSAPP` / `HELP_EMAIL` |
| MP-01 | Policy pages and recorded consent | — | M | ☑ code on `main`; text is a draft ([POLICY_REVIEW.md](POLICY_REVIEW.md)) |

Order: Phase 1 = T-01 → T-15 (T-04 can run any time after T-01; T-07 needs a PayHere sandbox account). Phase 2 = T-16–T-19 (independent of each other). Phase 3 = T-20 → T-21; T-22 independent. QA fixes = T-23–T-36 from [QA_FIX_PLAN.md](QA_FIX_PLAN.md) (owner tasks O-1–O-5 and decisions D1–D6 live there); suggested order T-23 → T-36 → T-29 → T-24 → T-25 → T-26 → T-27 → T-28, then P2 (T-30–T-33), then P3 (T-34, T-35).
Status: ☐ todo · ◐ in progress / partial · ⛔ blocked · ☑ completed (verified) · ✖ dropped — add "uncommitted" or the commit hash in Notes
Size: S ≈ one sitting · M ≈ one or two · L = split before starting

## Definition of done (every task)
- Completion criteria met; lint, typecheck and relevant tests pass (commands in CLAUDE.md).
- Work loop in [CLAUDE.md](../CLAUDE.md) followed; committed only after approval.

## Tasks

### T-01 — Project setup + dark neon theme
- **Scope:** in — Next.js (App Router, TS, `src/` optional), Tailwind, shadcn/ui, dark neon theme tokens, base layout (header/footer/nav placeholders), ESLint, Vitest, `.gitignore`, `.env.example`; fill the Commands table in CLAUDE.md; create `docs/PROJECT_MAP.md`. out — database, auth, features.
- **Completion criteria:** dev server renders a themed home page; lint, typecheck, build and a sample Vitest test pass; mobile width has no horizontal scroll.
- **Verification:** run dev/lint/typecheck/build/test; screenshot at desktop and 375px.
- **Status:** ☑ 2026-11-25 — lint, typecheck, build, Vitest pass; screenshots at desktop + 375px (no horizontal scroll). Uncommitted.

### T-02 — Database schema (Phase 1) + seed
- **Scope:** in — Prisma + Postgres connection; models User, Address, Vendor, Plan, Subscription, SubscriptionPayment, Category, Product, ProductVariant, ProductImage, Order, VendorOrder, OrderItem (see REQUIREMENTS.md); seed admin user, three plans, categories. out — Phase 2/3 models.
- **Completion criteria:** migration applies on a clean DB; seed is re-runnable.
- **Verification:** migrate reset + seed; Prisma Studio or a query check.
- **Status:** ☑ 2026-11-25 — `init` migration applied to a fresh DB via `migrate deploy`; seed run 3× with stable counts (1 admin / 3 plans / 6 categories); query through `src/lib/db.ts` OK; lint, typecheck, build, test pass. Local Postgres only. Uncommitted.

### T-03 — Auth + role guards
- **Scope:** in — Auth.js (email/password + Google), sign up/in/out pages, session role, server-side guards for `/vendor/*` and `/admin/*`. out — phone OTP.
- **Completion criteria:** customer cannot reach vendor/admin routes; admin can; guards enforced server-side.
- **Verification:** unit tests for guards; manual login per role.
- **Status:** ☑ 2026-11-25 — Auth.js v5 (JWT sessions, Prisma adapter) with email/password (bcryptjs) + Google (enabled only when `AUTH_GOOGLE_ID/SECRET` set); `/sign-in`, `/sign-up`, sign-out; proxy (optimistic) + `requireRole` (DB role) guards on `/admin/*` (ADMIN) and `/vendor/*` (VENDOR). 15 tests; manual login as customer/vendor/admin OK. Google not verified (no creds). Uncommitted.

### T-04 — Image upload
- **Scope:** in — Cloudinary signed upload helper, reusable upload component, size/type limits. out — feature forms.
- **Completion criteria:** authorized user uploads an image and gets a URL; oversize/wrong type rejected.
- **Verification:** unit test for validation; manual upload with test credentials.
- **Status:** ◐ 2026-11-25 — signed direct browser→Cloudinary upload (`src/lib/uploads/`: server action `signImageUpload` behind `requireUser`, SHA-1 signer, response-signature verifier, per-user folders; `ImageUpload` component); JPEG/PNG/WebP ≤ 5 MB checked on client and before signing, `allowed_formats` + 2000px cap signed so Cloudinary enforces them; dev page `/dev/upload` (404 in prod). 27 new tests; lint, typecheck, build pass; manual on dev: signed-out → sign-in, GIF and >5 MB rejected, valid PNG reaches the server ("not configured"). **Not verified:** real upload returning a URL — needs `CLOUDINARY_*` keys (owner). Uncommitted.

### T-05 — Vendor application + admin review
- **Scope:** in — application form (shop name, NIC/BR, contact, bank details, documents), vendor status page, admin queue with approve/reject + reason.
- **Completion criteria:** apply → `PENDING`; admin approve sets `APPROVED` and VENDOR role; reject stores reason; duplicate applications blocked.
- **Verification:** tests for status transitions; manual flow.
- **Status:** ◐ 2026-11-25 — `/become-a-vendor` (form + status; outside `/vendor`), `/admin/vendors` queue (status filter) + `/admin/vendors/[id]` review (approve / reject with reason). Server actions in `src/lib/vendors/actions.ts`: create → PENDING; one application per user (gate + unique `userId`); REJECTED can re-submit → PENDING; approve/reject only from PENDING (conditional `updateMany`); approve promotes CUSTOMER → VENDOR in one transaction. NIC/BR docs upload as private Cloudinary `authenticated` assets, verified server-side (signature + own folder); admins see 5-min signed download links. "Go to my shop" refreshes the JWT role from the DB. 42 new tests (84 total); lint, typecheck, build pass; manual: signed-in customer sees form, `/admin/vendors` → /forbidden. **Not verified:** end-to-end manual apply → approve/reject in the browser (document upload needs `CLOUDINARY_*` keys). Uncommitted.

### T-06 — Plans + bank-slip subscriptions + expiry
- **Scope:** in — admin plan CRUD; vendor picks plan; bank slip upload → admin verify → subscription active for one month; shop hidden after grace period (daily cron); plan product limit helper.
- **Completion criteria:** unpaid/expired vendor's shop and products are hidden; limit helper returns correct remaining count.
- **Verification:** unit tests for expiry and limits; manual slip flow.
- **Status:** ◐ 2026-11-25 — `/admin/plans` (CRUD; plans with subscriptions can only be deactivated), `/vendor/subscription` (pick plan + private bank slip → PENDING payment; renew same plan while live; one slip under review at a time), `/admin/subscriptions` (verify → ACTIVE for one calendar month, early renewal extends from period end; reject with reason). Rules in `src/lib/subscriptions/` (grace 3 days; `visibleVendorWhere`/`visibleProductWhere` hide shops by time even if the cron is late; `getProductAllowance`); daily cron `GET /api/cron/subscriptions` (`CRON_SECRET` bearer, `vercel.json` 18:30 UTC) ACTIVE → PAST_DUE → EXPIRED. Migration adds `SubscriptionPayment.rejectionReason`; bank slips now private. Plans: seed values kept (owner). 50 new tests (134 total); lint, typecheck, build pass; real-DB check of visibility/expiry/allowance ✓; manual: vendor sees pending slip, admin verifies → ACTIVE until +1 month, plan create/delete guard ✓, 375px ✓. **Not verified:** real slip upload (needs `CLOUDINARY_*`), cron over HTTP with a secret (needs `CRON_SECRET`). Uncommitted.

### T-07 — PayHere recurring subscriptions
- **Scope:** in — PayHere lib (hash, signature check), recurring checkout for plans, `notify_url` webhook updating Subscription/SubscriptionPayment, cancel. Out — plan changes while live, refunds/chargeback handling, admin-side cancel.
- **Completion criteria:** (1) checkout hash and notify `md5sig` follow PayHere's formulas (server-side only; secret never sent to the browser); (2) a notify with a missing/invalid signature or another merchant ID is rejected (400) before any state change; (3) a successful first charge (plan price, LKR) records a VERIFIED payment and makes the subscription ACTIVE for one month; (4) each successful installment extends the period by one month from the current end, idempotent by `payment_id` and safe under concurrent notifies; (5) failed/pending notifies change nothing (cron expiry still applies); (6) vendor can turn auto-renew off (Subscription Manager API) and `RECURRING_STOPPED` does the same — the paid period runs out; (7) card payment hidden until merchant ID/secret are set; bank slips still work (blocked only while auto-renew is on); (8) a real sandbox payment activates the subscription.
- **Verification:** unit tests for hash/signature, notify handling, actions, cancel API; real-DB signed notifies against the dev server; PayHere sandbox run.
- **Status:** ◐ 2026-11-28 — criteria 1–7 met: `src/lib/payhere/` (hash/sig, config, cancel API), `/api/payhere/notify`, `startPayhereCheckout` / `cancelAutoRenew`, vendor page "Pay by card" + auto-renew status/turn-off, PayHere refs in payment lists; no schema change (existing `payhereSubId`/`payhereRef`). 46 new tests (503 total); lint, typecheck, build pass; real-DB signed notifies ✓. **Not verified:** (8) real sandbox payment, and cancel against PayHere's API — need `PAYHERE_MERCHANT_ID/SECRET` (+ `PAYHERE_APP_ID/SECRET`) and a public `notify_url` (tunnel). Uncommitted.

### T-08 — Vendor product management
- **Scope:** in — vendor dashboard product list/create/edit/archive, variants (size/colour, stock), images, category, plan-limit enforcement.
- **Completion criteria:** vendor manages only own products; limit enforced server-side.
- **Verification:** tests for ownership and limit; manual CRUD.
- **Status:** ◐ 2026-11-25 — `/vendor/products` (list with allowance, archive/restore), `/vendor/products/new`, `/vendor/products/[id]` (edit; other vendors' ids → 404). `src/lib/products/`: Zod schema (LKR → cents, 1–30 variants with size/colour/SKU/optional price override/stock, no duplicate size/colour, ≤ 8 images), slug unique per vendor (`name`, `name-2`…; kept on edit), server actions with `requireRole(["VENDOR"])` + approved-vendor + ownership checks. Limit: create and restore call `getProductAllowance` (archived don't count; no live plan → blocked). Images: `<ImageUpload folder="products">`, server checks `verifyUploadSignature` + `isOwnUpload` and builds the `res.cloudinary.com` URL itself; ordered, first = cover. Edit replaces variants/images (removed variants deleted; order items keep snapshots via `SetNull`); archived products stay archived until restored (→ DRAFT). 39 new tests (173 total); lint, typecheck, build pass; manual (dev, temporary vendor on a 2-product plan, deleted after): create with 2 variants, duplicate name → `-2` slug, stale form past the limit refused server-side, edit (price, stock, remove variant), invalid price keeps inputs, foreign product → 404, archive frees a slot, restore, 375px no horizontal scroll. **Not verified:** real product image upload (needs `CLOUDINARY_*`). Uncommitted.

### T-09 — Storefront pages
- **Scope:** in — home (new/featured placeholders), category pages, search + filters (price, category, vendor), product page with variants, vendor shop page; SEO metadata.
- **Completion criteria:** only active vendors' products shown; works at 375px.
- **Verification:** tests for visibility query; manual browse.
- **Status:** ☑ 2026-11-25 — `src/lib/storefront/` (pure filters/where/sort/links + server-only queries, all on `visibleProductWhere`/`visibleVendorWhere`); pages `/` (categories, featured, new arrivals), `/shop` (search + category/shop/price filters, sort, pagination; plain GET form), `/categories/[slug]`, `/shop/[vendorSlug]`, `/shop/[vendorSlug]/[productSlug]` (gallery, variant picker with price/stock); per-page metadata, canonical, Open Graph, Product JSON-LD; `metadataBase` from `NEXT_PUBLIC_SITE_URL`. 25 new tests; lint, typecheck, build pass; manual browse with temporary fixtures incl. hidden/lapsed vendors and 375px. Not-found pages return 200 (streamed). Uncommitted.

### T-10 — Cart + checkout (COD, guest, split)
- **Scope:** in — cart (multi-vendor), guest or logged-in checkout, address, COD, per-vendor `VendorOrder` split, stock decrement in a transaction, order confirmation page.
- **Completion criteria:** multi-vendor cart creates one Order + N VendorOrders; out-of-stock blocked; totals in integer cents.
- **Verification:** unit tests for split, totals, stock race; manual checkout.
- **Status:** ☑ 2026-11-25 — browser cart (`src/lib/cart/`, localStorage, variant ids + quantities only) with add-to-cart on the product page and a header count; `/cart` and `/checkout` re-price from the DB via `quoteCart` (visible products only); `placeOrder` (COD, guest or signed-in) → `placeCodOrder` transaction: re-reads prices/visibility, conditional stock decrement (`stock >= qty`, rows in id order), one `Order` + one `VendorOrder` per vendor + `OrderItem` snapshots, order no. `ACR-YYMMDD-XXXXXX`; `/orders/[orderNumber]` confirmation (owner or the placing browser via httpOnly cookie). 26 new tests; lint, typecheck, build pass; real-DB race (3 concurrent buyers, last unit → 1 order); manual guest checkout with temporary fixtures, sold-out-at-submit refusal, 375px. Signed-in checkout covered by unit tests only. Uncommitted.

### T-11 — PayHere order checkout
- **Scope:** in — PayHere one-time payment for orders reusing T-07 lib; webhook marks paid; failed/cancelled handling restores stock.
- **Completion criteria:** sandbox payment marks order paid; invalid signature rejected.
- **Verification:** unit tests; PayHere sandbox run.
- **Status:** ◐ 2026-11-30 — card option at `/checkout` (only with merchant ID/secret); `placeCodOrder` takes `paymentMethod` (PAYHERE: same transaction, stock + coupon taken, zero total refused) and `placeOrder` returns signed one-time fields (`src/lib/checkout/payhere.ts`: order id `ORD-<id>-<time>`, form, classification, 60-min hold / 45-min pay-now); `/api/payhere/notify` dispatches `ORD-` ids to `applyOrderPayhereNotify` (`payhere-orders.ts`: row lock, PAID only for status 2 + LKR + exact total, idempotent by payment id, -1/-2 → release with stock + coupon use back, late payment after release logged for refund) and sends order-placed messages only once paid (card-aware wording); `expireUnpaidOrders` after each checkout + in the daily cron; order page states (confirming / not completed with Pay now + Cancel order / paid / cancelled); unpaid card orders hidden from vendor list, detail, dashboard count and actions (`vendorVisibleOrderWhere`). 31 new tests (534 total); lint, typecheck, build pass; browser run with fake keys (form intercepted, notifies signed locally). **Not verified:** real PayHere sandbox payment (no credentials). Uncommitted.

### T-12 — Vendor order handling + tracking
- **Scope:** in — vendor orders list/detail, confirm/ship/deliver/cancel with courier + tracking number; customer order tracking page (account or guest lookup by order no. + phone).
- **Completion criteria:** vendor sees only own VendorOrders; invalid status jumps rejected.
- **Verification:** tests for transitions and ownership; manual flow.
- **Status:** ☑ 2026-11-26 — `/vendor/orders` (status tabs with counts, 20 per page) + `/vendor/orders/[id]` (items, delivery details, confirm / ship with courier + optional tracking no. / deliver / cancel); rules in `src/lib/orders/rules.ts` (PENDING→CONFIRMED→SHIPPED→DELIVERED, CANCELLED only before shipping), `updateVendorOrder` server action scoped to the vendor's own VendorOrders with a status-conditional update; cancelling restores stock in the same transaction. Customer side: `/orders` (own orders by account or this browser's cookie + guest lookup by order no. + checkout phone, same error for unknown/wrong phone) and `/orders/[orderNumber]` now shows status, courier, tracking and timeline per shop, cancelled parts excluded from the COD total; checkout lands on `?placed=1`. 21 new tests (244 total); lint, typecheck, build pass; manual on dev with temporary fixtures (deleted). Uncommitted.

### T-13 — SMS + email notifications
- **Scope:** in — Notify.lk SMS + Resend email adapters with test mode; messages for order placed (customer + vendor), shipped (tracking), vendor approved/rejected, subscription due/expired.
- **Completion criteria:** each event sends via adapter; failures logged, not blocking the order.
- **Verification:** unit tests with mocked adapters.
- **Status:** ☑ 2026-11-26 — `src/lib/notifications/`: `messages.ts` (pure SMS + plain-text email per event, absolute links from `NEXT_PUBLIC_SITE_URL`), `adapters.ts` (Notify.lk SMS via POST form body, Resend email with escaped HTML; only `NOTIFICATIONS_MODE=live` sends, otherwise messages are logged), `notify.ts` (server-only senders that load the data, send all channels in parallel and log failures — never throw). Hooks run via `after()` once the change has committed: `placeOrder` (customer: checkout phone + guest/account email; each vendor: user phone/email), `updateVendorOrder` → SHIPPED (courier + tracking), approve/reject vendor, cron `runSubscriptionExpiry` (now returns changed ids via `updateManyAndReturn`) → PAST_DUE "renew by grace end" / EXPIRED "shop hidden". 29 new tests (273 total); lint, typecheck, build pass; real-DB run in test mode with temporary fixtures (deleted). **Not verified:** real Notify.lk / Resend delivery (no accounts); `after()` inside a running Next server (unit-tested with a mocked `after`). Uncommitted.

### T-14 — Admin panel
- **Scope:** in — dashboard counts; vendors, subscriptions/payments, categories, product moderation (hide), orders overview, users.
- **Completion criteria:** admin-only; actions audited with who/when.
- **Verification:** guard tests; manual check.
- **Status:** ☑ 2026-11-27 — `AdminAuditLog` model (actor id + email snapshot, action, target, note; migration `admin_audit`) written in the same transaction as every admin change: vendor approve/reject, slip verify/reject, plan create/update/delete, category create/update/delete, product hide/unhide, COD mark-paid (`src/lib/admin/`). Pages: `/admin` dashboard counts, `/admin/categories` (2-level CRUD; delete only when empty), `/admin/products` (search, hidden filter, hide with reason / unhide), `/admin/orders` + `/admin/orders/[orderNumber]` (filters, per-shop status, payable total, mark COD collected once every part is delivered/cancelled with ≥1 delivered), `/admin/users` (read-only), `/admin/audit`; admin nav in the guarded layout; vendor review page shows its history. `Product.hiddenAt/hiddenReason`; `visibleProductWhere` adds `hiddenAt: null` (storefront + checkout); vendor product list shows the hide reason. 32 new tests (305 total); lint, typecheck, build pass; manual (dev, temporary fixtures deleted after). Not verified: 375px layout of the new pages. Uncommitted.

### T-15 — Phase 1 E2E test + launch prep
- **Scope:** in — Playwright E2E (apply → approve → bank-slip subscribe → add product → guest COD order → ship → SMS mocked); Vercel project + env docs; domain steps. Deploy only with owner approval.
- **Completion criteria:** E2E passes locally; launch checklist written.
- **Verification:** Playwright run; build.
- **Status:** ☑ 2026-11-30 — `npm run test:e2e` (Playwright, `e2e/phase1.spec.ts`): fresh `acyncravers_e2e` DB + own dev server (port 3100, `.next-e2e/`); sign-up → apply (NIC upload) → admin approve → bank slip → admin verify → active product (image) → guest COD order → vendor confirm + ship → guest tracking page; SMS lines (approved, order placed customer + vendor, shipped with tracking) read from the test-mode log. Cloudinary mocked in the browser (fake account, mock response signed so the server checks run); card checkout not covered (no PayHere keys). Passed twice; tests, lint, typecheck, build pass. Launch checklist: `docs/LAUNCH_CHECKLIST.md` (Neon, Vercel env, domain, smoke test). Not deployed (owner approval). Uncommitted.

### T-16 — Reviews & ratings
- **Scope:** in — `Review` model (1–5 stars + optional comment, one per customer per product, editable); write/edit form on the product page for verified buyers; product rating summary + review list; vendor rating average on the shop page; admin hide/unhide with reason (audited) at `/admin/reviews`. out — review photos, vendor replies, helpful votes, ratings on product cards, review notifications.
- **Completion criteria:** only a signed-in customer with a DELIVERED order item for the product (their own `Order.customerId`) can submit — checked on the server, the vendor can't review their own product, input Zod-validated; re-submitting updates the same review (an admin-hidden review stays hidden); product page shows average, count and visible reviews (first name only, date) and `aggregateRating` in JSON-LD; shop page shows the vendor's average over its visible reviews; hidden reviews never appear or count publicly; admin hide needs a reason, writes an audit row in the same transaction, unhide restores; non-admins are refused.
- **Verification:** unit tests (rules, submit eligibility, admin hide/unhide + audit); lint, typecheck, build; manual in dev with temporary fixtures (delivered vs. undelivered buyer, hide/unhide).
- **Status:** ☑ 2026-11-27 — `Review` model + migration `reviews`; verified-buyer form on the product page, rating summary + list + JSON-LD `aggregateRating`, shop average, `/admin/reviews` hide/unhide (audited). Tests 328/328, lint, typecheck, build; manual in dev with temporary fixtures (deleted). Uncommitted.

### T-17 — Wishlist
- **Scope:** in — `WishlistItem` model (user + product, unique pair); save/remove button on the product page; `/wishlist` page listing saved products with remove; header link for signed-in users. out — wishlist on product cards, guest/localStorage wishlist, sharing, price-drop or back-in-stock alerts.
- **Completion criteria:** signed-in only — `requireUser` in the page and the server action, signed-out product page shows a "Sign in to save" link back to the product, signed-out `/wishlist` redirects to sign-in; input Zod-validated; saving checks on the server that the product is visible (`visibleProductWhere`: ACTIVE, not hidden, live shop), is idempotent (no duplicates) and capped at 100 items; removing always works and touches only the user's own row; `/wishlist` lists saved products newest first through `@/lib/storefront/queries`, showing products no longer on the storefront as "No longer available" (name only, no link or price); empty state; no horizontal scroll at 375px.
- **Verification:** unit tests (rules, toggle action, wishlist query visibility); lint, typecheck, build; manual in dev with temporary fixtures (save, reload, list, admin-hide → unavailable, remove, unsave on product page).
- **Status:** ☑ 2026-11-27 — `WishlistItem` + migration `wishlist`; `src/lib/wishlist/` (rules, Zod schema, `toggleWishlist` action, `isSaved`), `getWishlist` in storefront queries; product page save button (own `<Suspense>`), `/wishlist`, header link (≥ 640px). Tests 341/341, lint, typecheck, build; manual in dev with temporary fixtures (deleted). Uncommitted.

### T-18 — Coupons
- **Scope:** in — `Coupon` model (unique code, admin-wide when `vendorId` is null or one shop's, PERCENT 1–100 or FIXED LKR, optional expiry date and total usage limit, active flag, used count); `Order.couponId/couponCode/discountCents` + `VendorOrder.discountCents` (migration); admin `/admin/coupons` and vendor `/vendor/coupons` (create, deactivate/reactivate, list with uses); one code per order entered at checkout with a live preview; order pages show the discount. out — editing a coupon's value after creation, per-customer limits, minimum order amounts, free-shipping coupons, auto-applied promotions, giving a use back when a shop part is cancelled.
- **Completion criteria:** discount is computed on the server from DB prices only, in integer cents, on item subtotals (never shipping), never more than the subtotal it applies to; a shop coupon discounts only that shop's VendorOrder, an admin coupon spreads over every VendorOrder (percent per part; fixed split by subtotal, rounded so parts add up exactly); `placeCodOrder` re-reads and re-checks the coupon (active, not expired, uses left, applies to the cart) inside the order transaction and claims a use with a conditional update — two buyers racing for the last use can't both get it — and an invalid code refuses the order (nothing written) with a clear message instead of silently dropping it; Order/VendorOrder discounts stored so Order total = subtotal + shipping − discount, and `payableTotals` subtracts cancelled parts' discounts; codes are case-insensitive, Zod-validated, unique; admin create/deactivate/reactivate needs ADMIN and writes an audit row in the same transaction; vendors manage only their own coupons (`requireRole(["VENDOR"])` + ownership); no horizontal scroll at 375px on the new pages.
- **Verification:** unit tests (discount rules incl. rounding/caps, coupon validity, admin/vendor actions incl. ownership + audit, checkout with a coupon incl. the used-up path); lint, typecheck, build; manual in dev with temporary fixtures (admin + shop coupons on a 2-shop cart, invalid/expired code, usage limit reached, order pages show the discount).
- **Status:** ☑ 2026-11-27 — `Coupon` model + migration `coupons` (`Order.couponId/couponCode/discountCents`, `VendorOrder.discountCents`); `src/lib/coupons/` (pure discount rules incl. fixed split with exact rounding, Zod schemas, admin/vendor actions, server-only `loadCoupon`/`claimCouponUse`); checkout coupon box with live server quote (`quoteCart(items, code)`), `placeCodOrder` re-checks and claims a use inside the transaction (`CouponError` refuses the order); `/admin/coupons` (create, switch any coupon off/on, audited) and `/vendor/coupons` (own shop only); discount shown on customer/admin/vendor order pages, vendor list + "Collect on delivery" and the vendor order SMS/email use the amount after the shop's coupon share; `payableTotals` gives back cancelled parts' discounts. Tests 386/386, lint, typecheck, build; real-DB race (3 concurrent checkouts on a 1-use coupon → 1 order); manual in dev with temporary fixtures (deleted). Uncommitted.

### T-19 — Featured product slots
- **Scope:** in — vendors feature/unfeature their own products from `/vendor/products` up to the live plan's `featuredSlots`; `Product.featuredAt` (migration) orders slots; home "Featured" row shows featured products from public shops. out — paid one-off boosts, admin-picked features, featured badges on cards, rotation/scheduling, a featured filter on `/shop`.
- **Completion criteria:** feature/unfeature is a server action with `requireRole(["VENDOR"])` + approved vendor + ownership, input Zod-validated; featuring needs an own ACTIVE, not admin-hidden product and a free slot on the live plan (no live plan → 0 slots); the slot check is race-safe (vendor row locked, count + conditional update in one transaction — two simultaneous features at the last slot can't both succeed); unfeaturing always works on own products; archiving a product unfeatures it (frees the slot); the home row reads through `@/lib/storefront/queries` with `visibleProductWhere` and shows at most each shop's live `featuredSlots` (earliest featured first) so a shop that renewed on a smaller plan never shows more than it pays for; `/vendor/products` shows "N of M featured slots used", a Featured mark and a Feature/Unfeature button per product with a clear reason when it can't be featured, plus a notice when more products are featured than the plan allows; `refresh()` after writes; no horizontal scroll at 375px on `/vendor/products`.
- **Verification:** unit tests (slot rules incl. per-shop cap, feature/unfeature action incl. ownership, no slots, not active/hidden, full; archive unfeatures; home query visibility + cap); lint, typecheck, build; real-DB race (concurrent features at the last slot → one succeeds); manual in dev with temporary fixtures (Pro shop: feature 2, third refused, unfeature, archive frees slot, home row shows them; Basic shop sees 0 slots).
- **Status:** ☑ 2026-11-27 — `Product.featuredAt` + index, migration `featured_slots`; `src/lib/products/` (pure `featuredAllowance`/`featureError`/`capFeaturedPerShop`, `featureSchema`, `setProductFeatured` action locking the vendor row, `archiveProduct` unfeatures), `getFeaturedSlots` (`@/lib/subscriptions/server`); `getHomeProducts` featured row = up to 8, newest featured first, capped per shop at its live plan's slots; `/vendor/products` slot summary, ★ Featured mark, Feature/Unfeature button (`FeatureButton`), over-plan notice. Tests 400/400, lint, typecheck, build; real-DB race (4 concurrent features on a 2-slot plan → 2 succeed); manual in dev with temporary fixtures (deleted). Uncommitted.

### T-20 — Rental listings
- **Scope:** in — `RentalItem` (+ `RentalImage`) model, vendor CRUD at `/vendor/rentals` (create / edit / archive / restore), public `/rentals` list (search + pages) and `/rentals/<vendorSlug>/<rentalSlug>` detail, shop page rentals row, nav link; plan limits apply. out — booking requests, dates, availability, deposits (T-21); admin moderation of rentals.
- **Completion criteria:**
  - Rental = name, description, daily price (LKR cents), deposit (cents, may be 0), quantity (1–1000), status DRAFT/ACTIVE/ARCHIVED, up to 8 ordered images (signed Cloudinary uploads checked with `verifyUploadSignature` + `isOwnUpload`), slug unique per shop and fixed at creation.
  - Only an APPROVED vendor manages rentals, only its own (foreign id → 404 / refused); every action uses `requireRole(["VENDOR"])` and Zod.
  - Plan limit: rentals share the plan's `maxProducts` with products (non-archived products + rentals = listings; no live plan → 0). Creating or restoring a product or rental checks the limit under a vendor-row lock (`SELECT … FOR UPDATE`) in the create transaction, so simultaneous creates can't pass the limit.
  - Public reads only through `@/lib/storefront/queries` with a `visibleRentalWhere` filter (ACTIVE + visible vendor): drafts, archived rentals and rentals of hidden/lapsed shops never show; unknown → not found + `noindex`.
  - Detail page shows gallery, daily price, deposit, quantity, shop link, description and a "booking requests open soon" note; metadata (title, description, canonical, og:image).
  - Unit tests for rules, schemas, actions (role, ownership, limit, images) and the public queries' filter; lint, typecheck, tests, build pass; browser check of vendor CRUD + public pages incl. 375px.
- **Verification:** `npm test`, lint, typecheck, build; real-DB race for the shared limit; dev browser run with temporary fixtures (deleted after).
- **Status:** ◐ 2026-11-28 — all criteria met and verified except a real rental image upload (no Cloudinary keys, same as T-08; tested with a Cloudinary demo image). Tests 434/434, lint, typecheck, build ✓; real-DB race ✓; browser ✓. Uncommitted.

### T-21 — Rental booking requests + deposit
- **Scope:** in — `RentalBooking` model (migration `rental_bookings`), booking request form on the rental page, customer `/bookings` + `/bookings/<no>` (accept quote with deposit, cancel), vendor `/vendor/bookings` (status tabs) + `/vendor/bookings/<id>` (quote / re-quote, decline, deposit received, completed), PayHere one-time deposit on the shared notify route, SMS/email at each step, availability per day. out — admin view of bookings, deposit refunds through PayHere, availability calendar UI, guest bookings, delivery fee, reviews of rentals.
- **Completion criteria:**
  - Booking = number `RNT-YYMMDD-XXXXXX`, rental + shop, signed-in customer, quantity (≤ rental quantity), start/end Sri Lanka calendar days (from tomorrow, within 365 days, ≤ 30 days, inclusive count), snapshot of name + daily price + estimate (daily × days × qty), contact name + Sri Lankan mobile, optional location/note; statuses REQUESTED → QUOTED → CONFIRMED → COMPLETED, DECLINED (shop, with reason) and CANCELLED (customer) only before confirmation.
  - Requests only for public rentals (`visibleRentalWhere`), not the customer's own shop, max 10 open requests per customer, refused when the quantity isn't free on every requested day.
  - Shop quotes final price (> 0) + deposit (≥ 0; defaults: estimate, listed deposit × qty) and may re-quote while open; only its own bookings (foreign id → unknown/404); conditional updates so double clicks can't both apply; no quote change/decline while a card deposit checkout is open.
  - Customer accepts the quote they saw (`quotedAt` must match): deposit 0 or "on delivery" → CONFIRMED; card (only when PayHere keys are set) → dates held 60 min + signed one-time PayHere form (`BKG-<id>-<time>`). Availability re-checked under a rental-row lock (`SELECT … FOR UPDATE`): confirmed bookings and open card holds count, by busiest day.
  - `/api/payhere/notify` verifies `md5sig` first and dispatches `BKG-` ids: status 2 + LKR + exactly the deposit → CONFIRMED + deposit PAID (idempotent by payment id); -1/-2 → hold dropped; payments for cancelled/declined/re-quoted bookings or taken dates are recorded and logged for a manual refund.
  - Shop marks an on-delivery deposit received and the booking completed (from the start date).
  - Notifications (test mode): requested → shop; quoted, declined, completed → customer; confirmed → both; cancelled → shop.
  - Unit tests for rules, schemas, PayHere helpers, notify handling, actions (role, ownership, transitions, availability, holds), messages and the notify route; lint, typecheck, tests, build, E2E pass; browser check incl. 375px.
- **Verification:** `npm test`, lint, typecheck, build, `npm run test:e2e`; real-DB race for the availability lock; dev browser run with temporary fixtures (deleted after) and fake PayHere keys (form intercepted, notifies signed locally).
- **Status:** ◐ 2026-11-30 — all criteria met and verified except a real PayHere sandbox deposit payment (no credentials, same as T-07/T-11). Tests 575/575, lint, typecheck, build, E2E 1/1 ✓; real-DB race ✓; browser ✓. Uncommitted.

### T-22 — Event listings (admin)
- **Scope:** in — `Event` model (migration), admin CRUD at `/admin/events` (create / edit / publish-unpublish / delete, audited), public `/events` list + `/events/<slug>` detail with an external ticket link, "Events" nav link. out — ticket sales, RSVPs, vendor-posted events, home-page events row, calendar export, event search/filters.
- **Completion criteria:**
  - Event = title (2–120), slug (unique, from the title, de-duplicated, fixed at creation), start date-time, optional end (after the start), venue (2–200), optional city, lineup (up to 30 names, one per line, each ≤ 80), optional description (≤ 5000), optional poster (one image in a public `events` upload folder, checked with `planImages` → only the admin's own signed upload), optional ticket URL (http/https only, ≤ 500), status DRAFT/PUBLISHED. Times are entered and shown in Sri Lanka time (+05:30).
  - Every admin action uses `requireRole(["ADMIN"])` + Zod and writes `recordAudit` in the same transaction (`event.create`, `event.update`, `event.delete`; `AdminAuditLog` link to `/admin/events`); unknown id → error / 404; invalid input keeps the form fields.
  - Public reads only through `@/lib/storefront/queries` with a `visibleEventWhere` filter (PUBLISHED): drafts never show; unknown or draft slug → not found + `noindex`. `/events` shows upcoming events (end, or start when no end, not yet passed; soonest first) and up to 12 recent past events (newest first); detail page shows poster, date/time, venue/city, lineup, description and a "Get tickets" link (`target="_blank"`, `rel="noopener noreferrer"`) only while the event hasn't ended ("This event has ended" otherwise); metadata (title, description, canonical, og:image).
  - Admin list shows status, date, upcoming/past; nav "Events" → `/events`; admin nav gets "Events".
  - Unit tests for rules (time parsing, upcoming split, ticket URL, lineup), schemas and actions (role, audit, poster check, unknown id); lint, typecheck, tests, build; browser check of admin CRUD + public pages incl. 375px.
- **Verification:** `npm test`, lint, typecheck, build; dev browser run with temporary fixtures (deleted after).
- **Status:** ◐ 2026-11-28 — all criteria met and verified except a real poster upload (no Cloudinary keys, same as T-04/T-08/T-20; poster display tested with a Cloudinary demo URL). `Event` + `EventStatus`, migration `events`; `src/lib/events/` (rules, schemas, actions), `listEvents`/`getVisibleEvent` in `@/lib/storefront/queries`; `/admin/events` (+ `new`, `[id]`), `/events`, `/events/[slug]`; nav + admin nav links; `events` upload folder; audit actions. Tests 457/457, lint, typecheck, build ✓; browser ✓. Uncommitted.

### T-37 — COD-first launch
- **Scope:** in — the eight Phase 1 items and the live card lock; steps, rules and dependencies in [COD_LAUNCH_PLAN.md](COD_LAUNCH_PLAN.md). out — card payouts to shops, automatic bank transfers, commission on rentals.
- **Completion criteria:** it is recorded per shop part who collects the cash and what is owed; the platform is never credited with COD money until an admin records receiving it; the ledger can't be edited; live card checkout can't be switched on by environment settings.
- **Verification:** `npm test`, `npm run test:db`, `npm run test:e2e`, lint, typecheck, build.
- **Status:** ☑ 2026-12-22 — all pass ([COD_LAUNCH_QA_REPORT.md](COD_LAUNCH_QA_REPORT.md)). Not merged or deployed.

### T-25, T-26 — Attempt limits and guest cash-order cap
- **Decisions (owner, 2026-12-22):** counters in our own Postgres (D1 b); no CAPTCHA (D2 c).
- **Rules:** wrong passwords 5 per email and 100 per address in 15 min; new accounts 20 per address per hour; failed order lookups 10 per order number and 50 per address in 15 min; unknown coupon codes 40 per address in 10 min; guest orders 30 per address per hour; 3 open guest cash orders per phone. Numbers live in `src/lib/rate-limit/rules.ts` and `MAX_OPEN_GUEST_COD`. Address limits are higher than the QA plan's because phones on one mobile network can share an address.
- **Behaviour:** counted before the work, atomically. Correct sign-ins, successful lookups, real coupon codes and refused orders don't use up tries. Emails and addresses are stored only as keyed hashes; the daily cron deletes old rows. If the counter fails, the attempt is allowed and logged.
- **Known limits:** someone can lock an email out of password sign-in for up to 15 minutes by typing wrong passwords; signed-in customers have no open-order cap.
- **Status:** ☑ 2026-12-22. 621 unit and 41 database tests, E2E, lint, typecheck and build pass; checked in a production build at 390 px, including direct calls to the sign-in address. Needs migration `20261222200000_rate_limits` before the code goes live. Not merged or deployed.

> T-27 and T-29 were built twice. After the merge on 2026-12-30, `main` keeps its own reset pages and phone menu, plus ending older sessions and the "password changed" email from this version; details that differ below describe the unused version.

### T-27 — Password reset
- **Behaviour:** `/forgot-password` gives the same answer for every email. The link works once for 30 minutes, a new link replaces the old one, and only its hash is stored. Saving a new password signs the account out everywhere (`User.sessionVersion`, checked in `getCurrentUser`), lifts its sign-in limit and emails the owner. Google-only accounts can set a password this way too.
- **Limits:** 5 requests per email and 30 per address per hour.
- **Safety:** on Vercel, reset links are never sent or logged unless `NOTIFICATIONS_MODE=live`, because test mode prints emails to the log.
- **Status:** ☑ 2026-12-22. 627 unit and 46 database tests, E2E, lint, typecheck and build pass; full flow checked in a production build at 360 px. **Not verified:** a real email (needs `RESEND_API_KEY`, `EMAIL_FROM`, `NOTIFICATIONS_MODE=live`; links use `NEXT_PUBLIC_SITE_URL`). Needs migration `20261222220000_session_version` before the code goes live: without it nobody can sign in. Not merged or deployed.

### T-29 — Phone and tablet header
- **Behaviour:** below 1024 px the account links (My shop or Admin, Wishlist, Orders, Bookings, Sign out) are in the menu, with the main links too below 768 px. The menu closes after a choice, on Escape and on a tap outside.
- **Status:** ☑ 2026-12-22. 632 unit tests, E2E, lint, typecheck and build pass. No sideways scroll, cut-off or overlapping header items as guest, customer, vendor or admin at 320, 360, 390, 768, 1023, 1024 and 1280 px on 12 to 15 pages each (Chromium). No migration. Not merged or deployed.

### MP-03 — Suspend a shop and hide rentals
- **Suspend/restore:** `/admin/vendors/[id]`, with a reason, audited, and the shop is told (`suspendVendor`, `restoreVendor`). `Vendor.status = SUSPENDED` takes the shop, products and rentals off the storefront and out of checkout through `visibleVendorWhere`.
- **Still allowed while suspended:** open orders, confirmed bookings, returns, money, declining booking requests, and turning card auto-renew off. **Blocked:** new orders and bookings, quoting or accepting an unconfirmed booking, editing listings, paying for a plan.
- **Plan time:** keeps running during a suspension, and card auto-renew keeps charging until the shop turns it off.
- **Hide a rental:** `/admin/rentals`, like products. The shop sees the reason on its Rentals page; no message is sent.
- **Status:** ☑ 2026-12-22. 648 unit and 50 database tests, E2E, lint, typecheck and build pass; full flow checked in a production build at 360 px. Needs migration `20261222230000_suspend_shop_hide_rental` before the code goes live. Not merged or deployed.

### MP-02 — Shop contact and help
- **Shop number:** `/vendor/contact` sets `Vendor.contactPhone`, a public business mobile number. It starts empty, is optional, and is never filled from the private `User.phone`. The dashboard reminds shops that have none.
- **Buttons:** WhatsApp (wa.me link, message already written) and call, on the order page (order number), booking page (booking number) and shop page. Never for demo shops (`publicContactPhone`). They stay on open orders while a shop is suspended.
- **Platform help:** `/help`, linked from every footer, shows `HELP_WHATSAPP` and `HELP_EMAIL`. Until one is set it says details are coming. Redeploy after changing them.
- **Status:** ☑ 2026-12-22. 653 unit and 50 database tests, E2E, lint, typecheck and build pass; flow checked in a production build at 360 px. No WhatsApp message was really sent. Needs migration `20261222235000_vendor_contact_phone` before the code goes live. Not merged or deployed.

### MP-01 — Policy pages and recorded consent
- **Pages:** terms, privacy, returns, delivery, prohibited items and seller terms under `/policies/`, linked from every footer. Checkout, booking and sign-up link the ones that matter there. The returns page reads the return window from the settings on each visit.
- **Consent:** `SellerTermsAcceptance` stores shop, version and time; rows are only added. An application is refused without the current version. Existing shops see a banner and accept at `/vendor/terms`; a new `SELLER_TERMS_VERSION` asks everyone again. Not accepting doesn't block selling. Admins see it on the shop's page.
- **Draft:** while the version starts with `draft`, every policy page says it isn't final. Steps to finish: [POLICY_REVIEW.md](POLICY_REVIEW.md).
- **Status:** ☑ code 2026-12-22. 657 unit and 52 database tests, E2E, lint, typecheck and build pass; flow checked in a production build at 360 px. The owner's decisions are in the text (`draft-2`). ☐ Still needs the registered business details and a lawyer. Needs migration `20261222240000_seller_terms_acceptance` before the code goes live. Not merged or deployed.

### T-38 — PayHere marketplace payments
- **Scope:** pick and build the model PayHere confirms. Findings, options and the questions to send: [PAYHERE_MARKETPLACE_QUESTIONS.md](PAYHERE_MARKETPLACE_QUESTIONS.md).
- **Status:** ⛔ waiting for PayHere's written answers.

### T-39 — Lost & Found
- **Scope and criteria:** [LOST_AND_FOUND_DESIGN.md](LOST_AND_FOUND_DESIGN.md) (approved 2026-12-24); steps: [LOST_AND_FOUND_PLAN.md](LOST_AND_FOUND_PLAN.md).
- **Verification:** `npm test`, lint, typecheck, build, `npm run test:e2e`; real local database (simultaneous confirmations, privacy at each step); dev browser run with temporary accounts (deleted after).
- **Status:** ◐ 2026-12-24 — built and verified except a real photo upload (no Cloudinary keys, same as T-04). Migration `lost_found`. After merging with T-37, T-25 and T-26: 719 unit and 41 database tests, lint, typecheck, build, E2E ✓; real-DB race ✓; browser ✓. Merged into `main` (built as T-23, renumbered because T-23–T-36 are the QA tasks).

> T-16–T-22 get full completion criteria at the start of their own conversation.

## QA fix tasks (T-23–T-36)
> From the 2026-12-01 audit ([QA_FULL_AUDIT_REPORT.md](QA_FULL_AUDIT_REPORT.md)). Full entries (problem, verified root cause, files, approach, tests, acceptance, notes) are in [QA_FIX_PLAN.md](QA_FIX_PLAN.md) — read the task's section there. Branch `fix/T-xx-short-name`; never commit to `main`.

### T-23 — CI: GitHub Actions
- **Scope:** in — `.github/workflows/ci.yml` running lint, typecheck, `vitest`, build on PRs and pushes to `main` (P1, DEF-011). out — E2E job (optional follow-up), deploy changes.
- **Completion criteria:** green **CI** check on a PR; a failing test turns it red; no secrets in the workflow (ENV-008).
- **Verification:** open a test PR; owner then adds branch protection (O-4).
- **Status:** ☑ on `main`, see PROGRESS.md.

### T-24 — Security headers + CSP
- **Scope:** in — `headers()` in `next.config.ts`: frame, nosniff, referrer, permissions, static CSP allowing Cloudinary + PayHere (P1, DEF-005). out — nonce CSP.
- **Completion criteria:** SEC-013 passes; checkout (incl. PayHere redirect), uploads and sign-in show no CSP violations; builder unit-tested.
- **Verification:** `npm test`, lint, typecheck, build; `curl -I`; browser console check.
- **Status:** ◐ 2027-01-01 — `src/lib/security/headers.ts`. Frame, nosniff, referrer and permissions headers are enforced; the full CSP is Report-Only (D4 option a). Checked on a local production build: 14 pages, one harmless report (Zod). **Not verified:** PayHere and a real Cloudinary upload (no keys). Left: owner decides when to enforce.

T-25 and T-26 are built: see their entry above.

T-27 is built: see its entry above.

### T-28 — Email verification
- **Scope:** in — verify link on sign-up, verify/resend actions, `emailVerified` gate per decision D3 (P1, DEF-006). out — backfill of existing users without owner approval.
- **Completion criteria:** AUTH-007 passes; gated actions refuse unverified users; E2E spec updated.
- **Verification:** `npm test`, lint, typecheck, build, `npm run test:e2e`.
- **Status:** ☐ — depends on T-27 and owner decision D3.

T-29 is built: see its entry above.

### T-30 — Home CLS + self-hosted hero
- **Scope:** in — reserve the hero box, self-host the 4 hero images (P2, DEF-010, DEF-014). out — redesigning the hero.
- **Completion criteria:** PERF-002 CLS < 0.1 (3 loads, desktop + 390 px); PERF-004 no `cdn.21st.dev` requests.
- **Verification:** Performance trace before/after; lint, typecheck, build.
- **Status:** ☐ — needs owner decision D6; confirm the shifting element first.

### T-31 — SEO: robots, sitemap, noindex, soft 404
- **Scope:** in — `src/app/robots.ts`, `src/app/sitemap.ts`, noindex when `VERCEL_ENV` isn't production, soft-404 investigation (P2, DEF-015, DEF-016, DEF-008 code part). out — JSON-LD additions.
- **Completion criteria:** SHOP-017 passes; Preview noindex + `Disallow: /`; SHOP-015 passes or is documented as WON'T FIX with evidence.
- **Verification:** `npm test`, lint, typecheck, build; `curl` the routes.
- **Status:** ◐ robots, sitemap and noindex built 2027-01-01 (`src/lib/seo.ts`). Left: missing pages still answer 200 (with `noindex`), because pages stream.

### T-32 — Booking/review cascade rules
- **Scope:** in — `RentalBooking`/`Review` relations to Restrict or SetNull + snapshots, migration (P2, DEF-012). out — account/shop delete UI.
- **Completion criteria:** DB-002 passes; migration applied on Preview first, then `migrate deploy` against the direct Neon URL before promote.
- **Verification:** `npm test`, lint, typecheck, build; real-DB delete check.
- **Status:** ☐ — needs owner decision D5.

### T-33 — Upload signing scope
- **Scope:** in — folder → role map in `signImageUpload`, byte limit enforced server-side (P2, DEF-013). out — orphan cleanup job.
- **Completion criteria:** SEC-021 passes; tests for each folder/role and oversize refusal.
- **Verification:** `npm test`, lint, typecheck, build.
- **Status:** ◐ 2027-01-01 — role map in `limits.ts`; stored size checked on save (`stored-size.ts`) for every upload form. 802 unit and 58 database tests, E2E, lint, typecheck and build pass. **Not verified:** a real Cloudinary account (no keys).

### T-34 — UX polish
- **Scope:** in — cart summary while problems exist + dropped-line notice (DEF-019), one Sri Lanka date formatter (DEF-020), live-vendor copy on `/become-a-vendor` (DEF-021), redirect signed-in users from sign-in/up (DEF-017) (P3). out — other copy changes.
- **Completion criteria:** CART-009, VEN-005 ("31 Dec 2026"), VEN-006, AUTH-008 pass; CART-008/CHK-003 still block checkout.
- **Verification:** `npm test`, lint, typecheck, build; browser check.
- **Status:** ☑ cart total, dates (`src/lib/dates.ts`) and shop copy built 2027-01-01; sign-in redirect 2027-01-02 (TASK-006). Verified in a browser 2027-01-02 (TASK-077). Not built: the dropped-line notice (TASK-080).

### T-35 — Accessibility: skip link + heading order
- **Scope:** in — skip link to `<main id="main">`, h2 above product grids (P3, DEF-022). out — contrast audit (O-5).
- **Completion criteria:** A11Y-004, A11Y-005 pass; focus ring visible on the skip link.
- **Verification:** `npm test`, lint, typecheck, build; keyboard check on the audit's 9 pages.
- **Status:** ◐ built 2027-01-01.

### T-36 — Docs refresh
- **Scope:** in — CLAUDE.md, PROGRESS.md, LAUNCH_CHECKLIST.md reflect the live deploy, commits and env state (names only) (P3, DEF-018; recommended early). out — new docs.
- **Completion criteria:** ENV-009 passes; owner confirms each ticked checklist item.
- **Verification:** read-through by the owner.
- **Status:** ☐ — after O-1, O-2.

## Open decisions
- Hosted Postgres (Neon or Supabase): deferred — local Postgres for now; decide before T-15 deploy.
- T-04: Cloudinary or Cloudflare R2.
- T-06: plan prices, product limits, featured slots per tier; grace period length.
- T-07/T-11: PayHere sandbox credentials (owner).
