# COD-first launch — QA report (T-37)

> 2026-12-22 · branch `claude/sweet-pascal-y0fc38` · local databases only (`acyncravers`, `acyncravers_test`, `acyncravers_e2e`).
> No real payment, SMS or email was sent. Production was not opened or changed. Nothing was merged or deployed.
> Plan and rules: [COD_LAUNCH_PLAN.md](COD_LAUNCH_PLAN.md).

## Result
All eight Phase 1 items are built and pass their tests. Ready for the owner's review; the open points below come before launch.

| Check | Result |
|---|---|
| Unit tests (`npm test`) | 657/657 |
| Real-database tests (`npm run test:db`) | 52/52 |
| Browser test, full COD cycle (`npm run test:e2e`) | 1/1 |
| Lint, typecheck, production build | pass |
| Upgrade of a database that already holds an old paid order | pass: the order is unchanged, no ledger entries are made |

## Phase 1 items
| # | Item | How it was tested | Result |
|---|---|---|---|
| 1 | Vendor-wise order records | Two-shop orders; each shop sees and changes only its part | Pass |
| 2 | Commission | 5% without any setup; on items after coupon, not on delivery; per-shop rate; later rate change leaves placed orders alone; charged once when delivery is clicked twice | Pass |
| 3 | COD collection | Shop, shop's courier and platform as collector; short cash with a reason; corrections post only the difference; other shops refused | Pass |
| 4 | Ledger and payouts | Shop pays commission; platform pays shop; two admins paying at once; repeated bank reference; the database refuses edits and deletes | Pass |
| 5 | Cancellation | Customer, shop and admin; stock and coupon returned; cancel and ship at the same moment; failed delivery | Pass |
| 6 | Returns and refunds | Full and partial; double request; double refund; no refund above the cash recorded; rejection reviewed by an admin; window closed | Pass |
| 7 | Delivery fees | By district and free-delivery threshold; shown on product page, cart and checkout; order refused if the total changed | Pass |
| 8 | Reconciliation and reports | Totals per shop, list of orders to chase, mismatch alert, CSV download | Pass |
| — | Live card lock | Live keys never offer card checkout for orders, rental deposits or vendor plans; sandbox needs its own switch and never works on Production | Pass |

The phone layout was checked at 390 px on five screens: admin finance, admin order, customer order, delivery fees and vendor money.

## Found and fixed
- **A guest's earlier orders dropped off their list.** After a second order in the same browser, the first order's page showed "not found". Older bug (T-10): the cookie covered only `/orders`, so checkout could not read it. Now site-wide, with a new name. After release, guests with older orders look them up once with order number and phone.
- **5% launch commission and coupon funding (owner, 2026-12-22).** Platform coupons used to come out of the shop's money. They are now paid back to the shop's balance on delivery and taken back in proportion on refunds ([plan, section 4](COD_LAUNCH_PLAN.md)).
- **Commission stayed on some fully refunded orders** when the customer had paid short. Now all of it is given back.

## Limits
- **Payments between shops and the platform are bank transfers outside the site.** The site records what people enter; it can't see the bank.
- **Cash amounts are reported by the shop.** The admin list shows missing and short amounts, but can't show a shop that reports wrongly.
- Commission is charged on delivery even when the cash is short; an admin can post an adjustment.
- A platform coupon has no budget cap in LKR; use its use limit and end date.
- Rental bookings carry no commission and are not in the ledger.
- Returns are for COD orders only.

## Not tested
- PayHere, even sandbox: no keys here. The webhook's signature check is covered by unit tests.
- Real SMS, email and Cloudinary uploads (test mode or mocked).
- Neon and Vercel: the migration ran on local PostgreSQL 16 only.
- Heavy traffic. Races were tested with two requests at once.

## Launch blockers
Settings checked on the Vercel project on 2026-12-22, by name only. Settings shared across the Vercel team may not show there.

**Missing Production settings**
1. `CLOUDINARY_*`: without them nobody can upload images, so new shops can't send their ID documents and products have no photos.
2. `PLATFORM_BANK_DETAILS`: shops can't see where to pay commission or plan fees. With cards locked, bank transfer is the only way to pay.
3. `NOTIFY_LK_*`, `RESEND_API_KEY`, `EMAIL_FROM`, then `NOTIFICATIONS_MODE=live`: without them no order SMS or email goes out. Also `HELP_WHATSAPP` and/or `HELP_EMAIL`: without them `/help` shows no way to reach you.

**Release steps**

4. Back up the Production database and run all seven new migrations **before** the new code goes live.
5. Every existing shop sets its delivery fee. **A shop without one can't take orders** once the code is live.
6. Try the release on Preview first. Preview has no `DATABASE_URL` now, but its current build (1 December) shows the same product IDs as Production and probably still uses that database. Until Preview has its own database and a new build, treat changes made there as real.

**Owner decisions and business checks**

7. Tell shops about the 5% commission; the earlier decision was "no commission". The policy pages and shop consent are built, but the text is a **draft**: finish [POLICY_REVIEW.md](POLICY_REVIEW.md) with a lawyer before going live. The business must be registered first, so its name and address can be shown.
8. Confirm the 7-day return window, and how often shops settle.

**Open security work** (`docs/qa-fix-plan` branch): limits on guest COD orders and sign-in attempts (T-25, T-26) and password reset (T-27) are now built on this branch. Password reset needs live email (item 3).

Not a blocker for a COD launch: PayHere. Live cards stay locked.
