# Marketplace feature roadmap

Date: 2026-12-22. **P0 list approved by the owner on 2026-12-22; T-25, T-26, T-27, T-29, MP-01, MP-02 and MP-03 are built on the branch. The MP-01 policy text is still a draft. The rest is not started.** Reasons are in [MARKETPLACE_BENCHMARK_REPORT.md](MARKETPLACE_BENCHMARK_REPORT.md), acceptance criteria in [MARKETPLACE_FEATURE_BACKLOG.md](MARKETPLACE_FEATURE_BACKLOG.md).

- `MP-` items are new. `T-` items already exist: T-24 to T-36 in `docs/QA_FIX_PLAN.md` on branch `docs/qa-fix-plan`, T-37 and T-38 in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).
- Sizes: S about one sitting, M one or two, L must be split first, XL a project.

## Before any feature: owner steps

| Step | Why |
|---|---|
| Give Preview its own database, or protect it or turn it off (O-1) | The current Preview build probably still uses the Production database |
| Set Cloudinary, bank details, SMS and email on Production | Without them shops can't apply with documents, pay, or get messages |
| Review and merge T-37, with a database backup first | Many P1 items build on it |
| Every shop sets a delivery fee | A shop without one can't take orders |

## P0: before public launch

In suggested order.

| # | ID | Feature | Size | Depends on | Technical notes |
|---|---|---|---|---|---|
| 1 | T-25 | Rate limiting | M | None | Sign-in, sign-up, order lookup, coupons and guest checkout have no limits. Recommended choice: counters in our own Postgres (decision D1, option b) |
| 2 | T-26 | Guest cash-order abuse guard | S | T-25 | Fake cash orders hold stock and cost shops courier fees. Recommended: limits first, no CAPTCHA (decision D2, option c) |
| 3 | T-27 | Password reset | M | T-25, email keys | A shop that forgets its password loses access to its orders |
| 4 | T-29 | Mobile header | S | None | The audit found the menu can't be reached at 360 px when signed in. Most visits will be on phones |
| 5 | MP-01 | Policy pages and recorded consent | M | Owner text checked by a lawyer | New consent table. Pages can be static; the return window is read at request time |
| 6 | MP-02 | Contact the shop and get order help | S | Shop agrees to show a business number | New `Vendor` contact field. Links use the wa.me format, so no WhatsApp API is needed |
| 7 | MP-03 | Suspend a shop and hide rentals | M | None | Reuse `visibleVendorWhere`, `recordAudit` and the product hide pattern |

## P1: first growth stage

In suggested order.

| # | ID | Feature | Size | Depends on | Technical notes |
|---|---|---|---|---|---|
| 1 | MP-05 | Missing order messages | S | SMS and email keys | Extend `src/lib/notifications/`. Reminders need an hourly job; the current cron is daily |
| 2 | T-24 | Security headers | S | None | Unchanged |
| 3 | T-31 | Sitemap, robots and not-found pages | M | None | Raise: this is the cheapest way to be found |
| 4 | T-28 | Email verification | M | T-27, email keys | Unchanged |
| 5 | MP-25 | Admin second sign-in step | M | T-27 | Check on the server in `requireRole`, not only at sign-in |
| 6 | MP-15 | Shop for this event | M | None | Two link tables. Shops could suggest items later |
| 7 | MP-07 | Reviews from guest buyers | M | T-25, T-27 | Reuses the order lookup rule `phoneMatchesOrder`. Security-sensitive |
| 8 | MP-09 | Stock list and low-stock alerts | M | SMS and email keys for alerts | Save only if stock is unchanged since loading, or change by difference |
| 9 | MP-16 | Rental availability calendar | S | None | Read-only; no schema change |
| 10 | MP-10 | Shop holiday mode | S | None | Add to `purchasableProductWhere`; plan time keeps running |
| 11 | MP-18 | Courier tracking links | S | Correct link for each courier | Settings list in code; check each link by hand |
| 12 | MP-24 | Safer coupon limits | M | T-37 merged | Uses are given back on cancellation as now |
| 13 | MP-21 | Monthly shop statement | S | T-37 merged | Read-only from the ledger; reuse `src/lib/finance/csv.ts` |
| 14 | MP-08 | Shop sales overview | M | T-37 merged | Read-only queries. No visit tracking, so no conversion rate yet |
| 15 | MP-19 | Order problem cases | M | MP-01, MP-02 | Must not write to the ledger directly |
| 16 | MP-20 | Report a product, shop or review | S | T-25, MP-03 | New report table |
| 17 | T-33 | Upload limits by role | S | None | Raise: needed before photo reviews (MP-06) |
| 18 | MP-04 | Shop logo and trust facts | S | Cloudinary keys | Column already exists |
| 19 | MP-06 | Photo reviews | M | Cloudinary keys, T-33 | New review image table; separate upload folder |
| 20 | MP-12 | Saved addresses | S | None | No schema change |
| 21 | MP-14 | Related and recently viewed products | S | None | Browser storage, like the cart |
| 22 | MP-13 | Better search and filters | M | None | PostgreSQL trigram index; check Neon allows the extension |
| 23 | MP-17 | Rental handover and deposit return | M | Owner rule on deposits | New statuses and fields. Keep out of the product ledger until the owner decides |
| 24 | MP-23 | Event search data and share buttons | S | T-31 | Escape text the way the product page does |
| 25 | MP-11 | Shop performance measures | M | T-37 merged | Confirmation time needs a new `confirmedAt`; no true value exists for older orders |

## P2: later

In suggested order.

| # | ID | Feature | Size | Depends on | Technical notes |
|---|---|---|---|---|---|
| 1 | MP-27 | Sale prices and flash deals | L | MP-24 | Touches price code everywhere; the total-changed check already helps |
| 2 | MP-28 | Event kits and bundles | L | MP-15, MP-27 | Return money split is the hard part |
| 3 | MP-29 | Organiser shops and event merchandise | L | MP-01, MP-15 | Add an owner to `Event`; no ticket sales |
| 4 | MP-33 | Personalised items | M | MP-01 | Same item with different text must be separate cart lines |
| 5 | MP-22 | Back-in-stock alerts | M | SMS and email keys, MP-09 | Prefer email, because SMS costs money |
| 6 | MP-34 | Sinhala and Tamil | L | MP-01, a translator | Sinhala and Tamil SMS hold fewer letters, so they can cost more |
| 7 | MP-30 | Bulk product upload | L | MP-09 | Images are harder than text; start with stock and price |
| 8 | MP-31 | Courier connection | L | MP-18, courier agreement | API access is by request; no public documents were found for most couriers |
| 9 | MP-35 | Saved searches and event reminders | M | SMS and email keys, MP-13 | Event reminders first |
| 10 | MP-26 | Product questions and answers | M | T-25, MP-20 | After MP-02 shows what people ask |
| 11 | MP-32 | Messages inside the site | L | MP-02, MP-20 | Build only if WhatsApp contact proves too weak |
| 12 | MP-36 | Personal recommendations | M | MP-14, MP-01 | Simple rules first, no AI service |
| 13 | T-38 | PayHere marketplace payments | L | T-37, PayHere's written answers | Waits for PayHere's written answers. No held payments or split payouts before that |

## P3: optional or unsuitable

In suggested order.

| # | ID | Feature | Size | Depends on | Reason |
|---|---|---|---|---|---|
| 1 | MP-37 | Points and referral rewards | XL | T-26, T-38 | Weak now: 5% commission leaves little to give. Adds a second kind of money to the ledger |
| 2 | MP-38 | Product comparison | S | MP-13 | Weak. Products have no shared technical fields |
| 3 | MP-39 | Make an offer | M | MP-32 | Mixed: people bargain, but cash orders have no binding payment. Rental quotes cover the useful part |
| 4 | MP-40 | Auctions | XL | T-38 | Unsuitable with cash on delivery. A winner can simply refuse the parcel |
| 5 | MP-41 | Abandoned cart messages | M | MP-01, SMS and email keys | Weak now: guests give no contact until checkout. Needs a server cart |
| 6 | MP-42 | Featured shops | S | MP-04, MP-11 | Later, with more shops. Reuse the featured product rules |
| 7 | MP-43 | Platform warehouse and delivery | XL | Company decision | Unsuitable at this size. Use couriers through MP-31 |

T-30 (home page layout shift), T-32, T-34, T-35 and T-36 keep the priority they have in the QA fix plan. T-23 (automatic checks on GitHub) should be done early, before many features are merged.

### Priority changes we suggest

| Task | QA plan | Here | Why |
|---|---|---|---|
| T-25 Rate limiting | P1 | P0 | Sign-in, sign-up, order lookup, coupons and guest checkout have no limits. Recommended choice: counters in our own Postgres (decision D1, option b) |
| T-26 Guest cash-order abuse guard | P1 | P0 | Fake cash orders hold stock and cost shops courier fees. Recommended: limits first, no CAPTCHA (decision D2, option c) |
| T-27 Password reset | P1 | P0 | A shop that forgets its password loses access to its orders |
| T-29 Mobile header | P1 | P0 | The audit found the menu can't be reached at 360 px when signed in. Most visits will be on phones |
| T-31 Sitemap, robots and not-found pages | P2 | P1 | Raise: this is the cheapest way to be found |
| T-33 Upload limits by role | P2 | P1 | Raise: needed before photo reviews (MP-06) |

## Rules for every item

- **Money:** changes only through `src/lib/finance/` and `src/lib/returns/`. The ledger stays append-only. Never assume the platform holds cash.
- **Cards:** no held payment, split payout or live card before PayHere confirms in writing.
- **Access:** check role and ownership on the server, and validate input with Zod.
- **Database:** additive migrations, run before the new code, tested on a copy with existing rows.
- **Existing features:** rentals and events must keep working as now.
- **Messages:** SMS costs money, so send one per real event and use email for the rest.

## Tests needed

| Area | Tests |
|---|---|
| Every item | Lint, typecheck, unit tests, build, and a check at 360 px and desktop |
| Orders, stock, coupons (T-26, MP-09, MP-10, MP-24, MP-27, MP-28) | Real database tests with two actions at the same moment; ledger totals still match |
| Sign-in and limits (T-25, T-27, T-28, MP-25) | Wrong tries, expired links, direct calls that skip the form |
| Access (MP-02, MP-07, MP-19, MP-21) | A different customer or shop gets nothing |
| Search (MP-13) | Hidden, demo, suspended and paused items never appear |
| Rentals (MP-16, MP-17) | Overlapping dates, last item, Sri Lanka day change |
| Uploads (MP-04, MP-06) | Wrong type, too large, another user's file |
| Before launch | The full E2E test on a separate Preview with its own database, using test SMS and no real payments |

## Risks and trade-offs

| Risk | What to do |
|---|---|
| Limits block real people who share one mobile network address | Limit mainly by email or phone; keep the address limit high |
| Moving contact to WhatsApp leaves no record for disputes | Keep decisions inside returns and cases (MP-19) |
| Fewer guest orders if checks are too strict | No CAPTCHA at first; add it only if fake orders continue |
| Few reviews and orders make scores unfair | Show performance only to the shop and admins, above a minimum number |
| Platform coupons cost more than the 5% commission | Add the LKR limit (MP-24) before any large campaign |
| Too many features for a small team | Finish P0 before starting any P1 item |

## Your decisions

1. Approve or change the P0 list.
2. Counters for limits in our own database (our advice) or an outside service (D1).
3. No CAPTCHA at first (our advice), or add one now (D2).
4. Who writes and checks the policy pages.
5. May shops show a WhatsApp number to all visitors, or only to people with an order? Our advice is orders first.
