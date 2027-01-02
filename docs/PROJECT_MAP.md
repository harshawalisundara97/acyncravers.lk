# acyncravers.lk — Project Map

> Read only when you need to locate code or understand how parts connect.
> Directories and key files only — not every file. Product decisions: [REQUIREMENTS.md](REQUIREMENTS.md).

## Directories
| Path | Responsibility |
|---|---|
| `src/app/` | Next.js App Router routes, root layout, global CSS |
| `src/components/layout/` | Site shell: header, footer, nav links |
| `src/components/ui/` | shadcn/ui components (added with `npx shadcn@latest add <name>`) |
| `src/lib/` | Shared helpers (`utils.ts` re-exports `cn`; `db.ts` Prisma client singleton) |
| `src/lib/auth/` | Auth helpers: `roles.ts` (protected prefixes, access check, safe callback URL), `guards.ts` (`requireRole`, server-only), `session-user.ts` (the account behind a session, shared with the proxy), `actions.ts` (sign in/up/out server actions), `schemas.ts` (Zod), `password.ts` (bcrypt), `credentials.ts` (password check + sign-in limit), `password-reset.ts` (server-only: reset links, T-27) |
| `src/lib/rate-limit/` | Attempt limits (T-25): `rules.ts` (pure: limits, visitor address, hashed key), `server.ts` (`takeAttempt`, `clearAttempts`, daily purge) |
| `src/lib/search.ts`, `src/lib/dates.ts`, `src/lib/seo.ts` | Shared pure helpers: every search word must match; dates in Sri Lanka time; which copy of the site search engines may list |
| `src/app/robots.ts`, `src/app/sitemap.ts` | `/robots.txt` and `/sitemap.xml` (paths from `listSitemapPaths` in `src/lib/storefront/queries.ts`) |
| `src/components/auth/` | Sign-in / sign-up form (client) |
| `src/lib/uploads/` | Image uploads: `limits.ts` (types/size/folders, who may use each folder, Zod), `cloudinary.ts` (server-only signer, `verifyUploadSignature`, `isOwnUpload`), `stored-size.ts` (server-only `hasOversizedUpload`: real size, checked on save), `actions.ts` (`signImageUpload` server action) |
| `src/lib/security/` | `headers.ts`: security headers and content policy for every response, used by `next.config.ts` |
| `src/components/uploads/` | `ImageUpload` client component (direct signed upload to Cloudinary) |
| `src/lib/vendors/` | Vendor applications: `schemas.ts` (Zod), `application.ts` (pure gate/transition rules, slug, doc refs), `documents.ts` (server-only doc verification + signed links), `actions.ts` (submit / approve / reject / open dashboard server actions) |
| `src/lib/policies/`, `src/app/policies/`, `src/components/policies/` | Policy pages (MP-01): `rules.ts` holds the page list and `SELLER_TERMS_VERSION`; the seller terms text is `seller-terms.tsx`; acceptance is saved by `acceptSellerTerms` / `submitVendorApplication` in `src/lib/vendors/actions.ts` |
| `src/lib/subscriptions/` | Plans + subscriptions: `rules.ts` (pure: grace period, expiry transitions, paid period, `visibleVendorWhere`/`visibleProductWhere`, product allowance, slip gate, `formatLkr`), `schemas.ts` (Zod), `server.ts` (server-only: live subscription, `getProductAllowance`, `runSubscriptionExpiry`, slip verify/links), `actions.ts` (plan CRUD, bank slip submit, verify/reject), `cron.ts` (bearer check) |
| `src/lib/payhere/` | PayHere (T-07, reused by T-11 orders): `hash.ts` (pure: checkout hash, `verifyNotify` md5sig check, amount format/parse), `config.ts` (server-only env: merchant, sandbox/live, notify URL), `api.ts` (server-only Subscription Manager: cancel) |
| `src/lib/subscriptions/payhere.ts`, `payhere-notify.ts` | PayHere subscriptions: pure order id, gate, notify classification; server-only `applyPayhereNotify` (row lock, idempotent by `payment_id`) |
| `src/app/api/payhere/notify/` | PayHere `notify_url` for subscriptions (`SUB-`), orders (`ORD-`) and rental deposits (`BKG-`); signature checked before any change |
| `src/components/subscriptions/` | Plan form, bank-slip form, PayHere card checkout form, turn-off auto-renew button, payment review controls (client) |
| `src/app/admin/plans/`, `src/app/admin/subscriptions/`, `src/app/vendor/subscription/` | Plan CRUD, slip verification queue, vendor plan/payments page |
| `src/app/api/cron/subscriptions/` | Daily expiry job (Vercel Cron via `vercel.json`, `CRON_SECRET`) |
| `src/lib/products/` | Vendor products: `schemas.ts` (Zod: product, variants, images), `rules.ts` (pure: slug, listing-limit message, featured-slot rules, Cloudinary URL), `images.ts` (server-only `planImages`: verify kept ids + signed uploads, shared with rentals), `actions.ts` (create / update / archive / restore / feature server actions) |
| `src/lib/rentals/` | Rentals (T-20): `schemas.ts` (Zod), `rules.ts` (pure: `visibleRentalWhere`, list `where`, URL params, links, slug), `actions.ts` (create / update / archive / restore, shared listing limit under the vendor-row lock) |
| `src/components/rentals/`, `src/app/vendor/rentals/`, `src/app/rentals/` | Rental card/grid, form, archive button; vendor list/`new`/`[id]` edit; public `/rentals` list + `/rentals/[vendorSlug]/[rentalSlug]` detail |
| `src/lib/bookings/` | Rental bookings (T-21): `rules.ts` (pure: statuses, Sri Lanka dates, range checks, estimate, busiest-day availability, card hold, labels), `schemas.ts` (Zod), `payhere.ts` (pure: `BKG-` order id, one-time deposit form), `server.ts` (server-only: `lockRentalRow`, `availableFor`, `applyBookingPayhereNotify`), `actions.ts` (request / accept / cancel; shop quote / decline / deposit received / complete) |
| `src/components/bookings/`, `src/app/bookings/`, `src/app/vendor/bookings/` | Request form + rental-page panel, booking summary, customer and shop action controls; customer `/bookings` + `[bookingNumber]`; vendor list + `[id]` |
| `src/lib/events/` | Events (T-22): `rules.ts` (pure: Sri Lanka time parsing/format, lineup, ticket URL check, `visibleEventWhere`, upcoming/past split, slug), `schemas.ts` (Zod), `actions.ts` (admin create / update / delete, audited) |
| `src/components/events/`, `src/components/admin/event-form.tsx`, `src/app/admin/events/`, `src/app/events/` | Event card/grid; admin form + delete button; admin list/`new`/`[id]` edit; public `/events` + `/events/[slug]` |
| `src/lib/lost-found/` | Lost & Found (T-39): `rules.ts` (pure: whose turn, `replyView` = who may see proof and numbers, `canViewPost`, list filters, limits), `schemas.ts` (Zod), `queries.ts` (server-only reads, private fields filtered), `actions.ts` (post, reply, answer, finish, edit proof; post-row lock), `server.ts` (lock, private reply photos) |
| `src/components/lost-found/`, `src/app/lost-found/`, `src/app/admin/lost-found/` | Homepage banner, cards, post/reply forms, match controls; public list, `new`, `[id]`, `mine`; admin hide/unhide |
| `src/lib/storefront/` | Public catalog: `catalog.ts` (pure: URL filter parsing, listing `where`/sort, price range, variant label, links, meta description), `queries.ts` (server-only reads, always via `visibleProductWhere`/`visibleVendorWhere`; `requestNow`) |
| `src/components/storefront/` | Product card/grid, `ProductBrowser` (filters + results + pagination), gallery and variant picker (client), skeleton |
| `src/app/shop/`, `src/app/categories/` | `/shop` search, `/shop/[vendorSlug]` shop, `/shop/[vendorSlug]/[productSlug]` product, `/categories/[slug]` |
| `src/lib/cart/` | Browser cart: `cart.ts` (pure: add/set/remove, limits, lenient parse, Zod), `use-cart.ts` (client localStorage store, `useCart`, `cartActions`) |
| `src/lib/checkout/` | Checkout: `rules.ts` (pure: price + split per vendor, problems, order number), `schemas.ts` (Zod address/contact, districts), `server.ts` (server-only: `quoteItems`, transactional `placeCodOrder` for COD + card), `actions.ts` (`quoteCart`, `placeOrder`, `resumeOrderPayment`, `cancelUnpaidOrder`), `recent-orders.ts` (confirmation-access cookie), `payhere.ts` (pure: order PayHere id, one-time form, notify classification, unpaid hold), `payhere-orders.ts` (server-only: `applyOrderPayhereNotify`, `releaseUnpaidOrder`, `expireUnpaidOrders`) |
| `src/components/cart/` | Add-to-cart, header cart link, cart lines/totals/problems, cart view, checkout form (client) |
| `src/app/cart/`, `src/app/checkout/`, `src/app/orders/` | Cart, COD checkout, `/orders` tracking + guest lookup, `/orders/[orderNumber]` confirmation/tracking |
| `src/lib/orders/` | Order fulfilment: `rules.ts` (pure: VendorOrder transitions, transition data, stock to restore, payable totals, list params), `schemas.ts` (Zod), `actions.ts` (`updateVendorOrder`, `trackOrder`) |
| `src/lib/delivery/` | Delivery fees (T-37): `rules.ts` (pure: fee by district, free threshold), vendor settings action, `use-district.ts` (chosen district in the browser) |
| `src/lib/finance/` | Shop money (T-37): `rules.ts` (pure), `server.ts` (ledger posts, row locks), `actions.ts` (cash, settlements, settings), `reports.ts` + `csv.ts` (reconciliation) |
| `src/lib/returns/`, `src/components/returns/` | Returns and refunds (T-37): rules, actions; summary, steps, list |
| `src/app/admin/finance/`, `src/app/admin/returns/` | Reports, per-shop ledger and payments, CSV export; return reviews |
| `src/app/vendor/finance/`, `delivery/`, `returns/` | Shop balance and ledger, delivery fees, return requests |
| `tests/db/` | Real-database tests (`npm run test:db`; local `*_test` database only) |
| `src/lib/notifications/` | SMS + email: `messages.ts` (pure builders per event), `adapters.ts` (Notify.lk / Resend, test mode unless `NOTIFICATIONS_MODE=live`), `notify.ts` (server-only event senders; never throw, log failures) |
| `src/lib/admin/` | Admin panel: `rules.ts` (pure: audit actions/labels/entries, category parent rule, query parsing), `schemas.ts` (Zod), `audit.ts` (server-only `recordAudit` — call inside the change's transaction), `actions.ts` (categories, product hide/unhide, mark COD paid) |
| `src/components/admin/` | Admin nav, category form, product moderation (client) |
| `src/app/admin/categories/`, `products/`, `orders/`, `users/`, `audit/` | Category CRUD, product moderation, orders overview + `[orderNumber]` detail, user directory, audit log |
| `src/lib/reviews/` | Reviews: `rules.ts` (pure: verified-buyer `where`, eligibility, visible filter, rating summary/format, reviewer name), `schemas.ts` (Zod), `actions.ts` (`submitReview`), `server.ts` (server-only reviewer state for the product page) |
| `src/components/reviews/` | Star display, review form (client), product reviews section (summary, list, composer) |
| `src/app/admin/reviews/` | Review moderation (hide/unhide) |
| `src/lib/wishlist/` | Wishlist: `rules.ts` (pure: 100-item cap, join saved items with visible products, count label), `schemas.ts` (Zod), `actions.ts` (`toggleWishlist` add/remove), `server.ts` (server-only `isSaved`) |
| `src/components/wishlist/` | Save/remove toggle (client), product page `SaveToWishlist` (reads the session) |
| `src/app/wishlist/` | Signed-in user's saved products |
| `src/lib/coupons/` | Coupons (T-18): `rules.ts` (pure: usability, per-shop discount allocation, fixed split, labels, expiry date), `schemas.ts` (Zod: code, create form), `actions.ts` (admin create/switch audited; vendor create/switch own), `server.ts` (server-only `loadCoupon`, `claimCouponUse`) |
| `src/components/coupons/`, `src/app/admin/coupons/`, `src/app/vendor/coupons/` | Coupon create form + list/switch; admin (all coupons) and vendor (own) pages |
| `src/components/orders/` | Vendor order actions, order progress/timeline, guest track form, unpaid card order actions (pay now / cancel) |
| `src/app/vendor/orders/` | Vendor order list (status tabs) and `[id]` detail |
| `src/components/products/` | Product form (variants, ordered images), archive/restore and feature/unfeature buttons (client) |
| `src/app/vendor/products/` | Vendor product list, `new`, `[id]` edit |
| `src/components/vendors/` | Vendor application form, admin review controls (client) |
| `src/app/become-a-vendor/` | Public vendor application + status page (outside VENDOR-only `/vendor`) |
| `src/app/admin/vendors/` | Admin application queue and `[id]` review page |
| `src/app/dev/` | Dev-only test pages (`/dev/upload`; 404 in production) |
| `src/app/(auth)/` | `/sign-in`, `/sign-up` pages |
| `src/app/admin/`, `src/app/vendor/` | Role-guarded areas (layout runs `requireRole`); placeholder dashboards |
| `src/generated/prisma/` | Generated Prisma client (gitignored; `postinstall` runs `prisma generate`) |
| `prisma/` | `schema.prisma` (Phase 1 models), `migrations/`, `seed.ts` (idempotent upserts) |
| `public/` | Static assets |
| `docs/` | Plan, requirements, this map, `LAUNCH_CHECKLIST.md` (Neon + Vercel + domain), `MARKETPLACE_*.md` (benchmark, roadmap, backlog) |
| `TASK.md`, `PROGRESS.md` | Task queue; current state and where to resume |
| `AUDIT_LOG.md` | What was audited and tested, findings and their state |
| `.claude/commands/` | `/idea`, `/continue` and its twin `/continue-work` |
| `.github/` | Workflows `ci.yml`, `security.yml`, `deploy.yml` and the shared `actions/setup`; explained in `docs/CI_CD.md` |
| `e2e/` | Playwright E2E (T-15): `phase1.spec.ts`, `cloudinary-mock.ts` (browser-side upload mock), `e2e-env.mjs` (port, fake keys, E2E DB URL), `start-server.mjs` (recreate + migrate + seed the E2E DB, build the site and run it; log in `e2e/.output/`) |
| `src/lib/local-database.mjs`, `local-server.mjs`, `demo-reset.ts` | Checks before a command erases a database: address and Prisma command, server on this computer, demo reset |
| `scripts/demo/`, `tests/demo/` | Separate demo site on its own database, native here or on Supabase (`npm run demo:*`, settings in `.env.demo`): [report](testing/SUPABASE_DEMO_SETUP_REPORT.md) |

## Entry points
- `src/app/layout.tsx` — root layout: fonts, forced `dark` class, header/footer shell.
- `src/app/error.tsx`, `src/app/global-error.tsx` — error pages (shared `src/components/layout/error-notice.tsx`).
- `src/app/page.tsx` — home page (category links, Lost & Found banner, featured + new arrivals).
- `src/auth.ts` — Auth.js instance (`auth`, `signIn`, `signOut`, `handlers`) with Prisma adapter + Credentials; `src/auth.config.ts` — DB-free shared config (JWT role callbacks, Google).
- `src/proxy.ts` — Next 16 proxy: optimistic role redirects for `/admin/*`, `/vendor/*`, and sign-in for `/lost-found/new`, `/lost-found/mine`; sends signed-in people on from `/sign-in` and `/sign-up`; 404 for storefront addresses with nothing public behind them (`src/lib/storefront/page-exists.ts`).
- `src/app/api/auth/[...nextauth]/route.ts` — Auth.js route handler.

## Major modules
| Module | Responsibility |
|---|---|
| `src/app/globals.css` | Theme tokens (dark neon palette, `neon-*` colors, glow utilities) |
| `src/components/layout/nav-links.ts` | Main nav items |

## How parts connect
- Route (`src/app/**/page.tsx`) → layout components → shadcn/ui components → Tailwind tokens in `globals.css`.

## Where to find…
- **Auth / role checks:** `src/lib/auth/guards.ts` (server), `src/lib/auth/roles.ts` (route → roles); session type augmentation in `src/types/next-auth.d.ts`.
- **Theme / colors:** `src/app/globals.css` (`:root, .dark` block; `@theme inline` maps tokens to Tailwind).
- **Data model / DB access:** `prisma/schema.prisma`; import `db` from `@/lib/db` on the server.
- **Image upload:** `<ImageUpload folder=… onUploaded=… />` from `@/components/uploads/image-upload`; verify submitted images server-side with `verifyUploadSignature` + `isOwnUpload` + `hasOversizedUpload`. Private folders (`PRIVATE_UPLOAD_FOLDERS`) upload as `authenticated`; link with `privateDownloadUrl`.
- **Cart / checkout:** client cart via `useCart`/`cartActions` (`@/lib/cart/use-cart`); never trust client prices — price with `quoteItems`/`buildOrderPlan`; orders are created only by `placeCodOrder` (`@/lib/checkout/server`).
- **Order status changes:** only via `updateVendorOrder` (`@/lib/orders/actions`; transitions in `@/lib/orders/rules`); vendor order reads are always scoped by `vendor: { userId }`.
- **Notifications:** call a `notify*` sender from `@/lib/notifications/notify` inside `after(() => …)` only after the change has committed; add new message text in `messages.ts`.
- **Admin actions:** guard with `requireRole(["ADMIN"])` and write `recordAudit(tx, admin, …)` (`@/lib/admin/audit`) in the same transaction; add the action key in `AUDIT_ACTIONS`.
- **Reviews / ratings:** public reads `getProductRating`/`getVendorRating`/`getProductReviews` (`@/lib/storefront/queries`, hidden reviews excluded); writes only via `submitReview`.
- **Wishlist:** list via `getWishlist` (`@/lib/storefront/queries`; off-storefront items come back as unavailable, name only); writes only via `toggleWishlist`.
- **Coupons:** price with `applyCoupon` (`@/lib/checkout/rules`) / `quoteWithCoupon`; an order's coupon is re-checked and its use claimed only inside `placeCodOrder`; amounts per shop part: `partTotalCents`, customer payable: `payableTotals` (`@/lib/orders/rules`).
- **Public storefront reads:** `@/lib/storefront/queries` (never query products/vendors publicly without it).
- **Shop visibility / listing limit:** `visibleVendorWhere`, `visibleProductWhere` (`@/lib/subscriptions/rules`), `visibleRentalWhere` (`@/lib/rentals/rules`), `visibleEventWhere` (`@/lib/events/rules`); `getProductAllowance` (`@/lib/subscriptions/server`) counts products + rentals — to enforce it, call `lockVendorRow(tx, vendorId)` (`@/lib/subscriptions/lock`) then `getProductAllowance(vendorId, now, tx)` inside the create transaction.
- **PayHere:** verify every notify with `verifyNotify` (`@/lib/payhere/hash`) before changing state; build checkout fields server-side (`checkoutHash`, `getPayhereConfig`). Subscription state changes from PayHere only via `applyPayhereNotify`.
- **Tests:** `*.test.ts(x)` next to the code; setup in `vitest.setup.ts`.

## Configuration
| File | Purpose |
|---|---|
| `prisma.config.ts` | Prisma CLI config: schema path, migrations path, seed command, `DATABASE_URL` |
| `next.config.ts` | Next.js config (`distDir` from `NEXT_DIST_DIR` for E2E, Cache Components on, Tailwind via Turbopack loader, `res.cloudinary.com` image domain) |
| `components.json` | shadcn/ui config (style `base-nova`, Base UI primitives) |
| `eslint.config.mjs` | ESLint (next core-web-vitals + typescript) |
| `vitest.config.mts` / `vitest.setup.ts` | Vitest (jsdom, `@/` alias, jest-dom matchers) |
| `playwright.config.ts` | Playwright E2E (`e2e/`, one worker, web server `e2e/start-server.mjs`) |
| `.env.example` | Documented env keys (copy to `.env`) |
| `vercel.json` | Vercel Cron schedule (daily subscription expiry) |
| `.claude/launch.json` | Dev-server preview config |
