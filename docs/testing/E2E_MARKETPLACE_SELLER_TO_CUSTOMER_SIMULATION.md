# End-to-end marketplace simulation: seller application to customer purchase

This report covers two runs. **Part A** is the check made on 30 December 2026, after defects 1–4 were fixed. **Part B** is the original simulation of 29 December 2026, before the fixes, and its results are unchanged.

| | Part B: original, before fixes | Part A: after fixes |
|---|---|---|
| Code | Commit `30f400b` | `30f400b` plus uncommitted fixes |
| Server | Development server | Local production build |
| Complete journey | PASS | PASS |
| The same 80 simulation checks | 72 PASS, 8 FAIL | **79 PASS, 1 FAIL** (D-4b, search word order) |
| New edge-case checks for the four fixes | Not run | **28 PASS, 2 FAIL** (R3-k, R4-g); both fixed afterwards, see A10 |
| Checks on an upgraded older database | Not run | 3 PASS |
| Unit / database / end-to-end tests | 738 / 43 / 1 | 746 / 48 / 1, all pass; 748 / 50 / 1 after A10 |

# Part A: after the fixes

## A1. Result

- The four reported defects are fixed. Every check that failed because of them now passes.
- The complete journey passes, from seller registration to the admin's finance check.
- Two smaller gaps were found beside the fixes (R3-k and R4-g below). Neither was fixed during the verification. Both were fixed afterwards (A10).
- The site is not ready for a real pilot until the launch settings and business items in A8 are done.

## A2. Environment

| Item | Evidence |
|---|---|
| Journey database | New local database `acyncravers_verify_e2e`, all 17 migrations applied, then seeded. It started with 0 shops, 0 orders and only the test admin |
| Method | Real pages in Chromium. The database was read, not written, by the scripts. Repeated and forged requests were used only in negative and defect checks |
| Messages | All 198 logged messages counted during the run were test mode; none was sent |
| Network | The browser blocked everything outside this computer: only homepage pictures from `cdn.21st.dev` were requested |
| Pictures and payments | Cloudinary simulated; cash on delivery only |
| Existing databases | `acyncravers`, `acyncravers_catalogue` and the original run's `acyncravers_sim_e2e` were identical before and after |

## A3. Migration `20261229150000_order_checkout_key`

It adds one optional text column, `Order.checkoutKey`, and a unique index. It changes and deletes no rows.

| Check | Result |
|---|---|
| Fresh database: all 17 migrations | PASS, exit 0 |
| Running it again | PASS, "No pending migrations to apply" |
| Database matches the Prisma schema | PASS, exit 0, no difference |
| Upgrade of the original run's database (11 orders) | PASS, exit 0; every row in all 32 tables identical |
| Orders without a key, as older code creates them | PASS, many allowed |
| Same key for two different customers | PASS, allowed |
| Same key twice for one customer | PASS, refused by the unique index |
| `npm run db:migrate` on a copy of the development database | PASS, exit 0; applied only this migration, every row identical, no reset |
| UP-1: old customer opens an old order after the upgrade | PASS |
| UP-2: new order after the upgrade; the 11 old orders stay | PASS |
| UP-3: seller sees the old order; admin finance matches | PASS |

**Verdict:** safe and ready for the next environment. Take a backup and apply it **before** the new code: the new code needs the column, while older code works with or without it. Building the index briefly blocks new orders while it runs, which is negligible for a small table. It was tested on PostgreSQL 15 only, not on Neon.

The normal instruction, `npm run db:migrate`, is accurate for development. It has **not** been run on the real development database, so checkout there will fail until it is. For hosted databases use `npx prisma migrate deploy`.

## A4. The journey and all 80 checks

| ID | Check | Result |
|---|---|---|
| ENV-1 | Server and script use the dedicated local database, starting empty of shops/orders | PASS |
| A-1 | New seller registers through /sign-up | PASS |
| A-2 | Application form rejects incomplete and invalid input | PASS |
| A-3 | Complete application is submitted and saved | PASS |
| A-4 | Status is PENDING review and survives a reload | PASS |
| A-5 | Pending seller cannot open any seller page | PASS |
| A-6 | Pending shop is not public (direct URL, search, shop filter) | PASS |
| B-1 | Admin signs in through the normal sign-in page | PASS |
| B-2 | Application is in the admin queue and opens with the submitted details | PASS |
| B-3 | Admin approves; status changes with an audit record | PASS |
| B-4 | Seller sees the approval and can open the dashboard | PASS |
| B-5 | Approved shop without a plan is still hidden, and cannot add products | PASS |
| B-6 | Seller submits a bank slip for the Basic plan | PASS |
| B-7 | Admin verifies the slip; subscription becomes active for one month | PASS |
| B-8 | Shop is public once approved and subscribed | PASS |
| B-9 | Second seller approved through the admin UI (setup for N-7) | PASS |
| C-1 | Seller sets delivery fees (needed before orders) | PASS |
| C-2 | Product form refuses an invalid price | PASS |
| C-3 | Seller creates the product as a draft with image, price and stock | PASS |
| C-4 | Draft product is not public (direct URL, search, shop page) | PASS |
| C-5 | Seller publishes by switching Draft to Active; no admin approval step exists | PASS |
| C-6 | Published product page, shop page and search all show it | PASS |
| D-0 | Seller signs out | PASS |
| D-1 | Separate new customer registers | PASS |
| D-2 | Homepage loads and shows the product | PASS |
| D-3 | Full-name search from the shop search box | PASS |
| D-4 | Partial name, keyword and case variants | PASS |
| D-4b | Words in a different order still find the product | **FAIL** |
| D-5 | Product page: name, description, price, image, stock, shop | PASS |
| D-6 | Shop page lists the product; direct URL opens it | PASS |
| D-7 | Quantity is capped at stock and product goes into the cart | PASS |
| E-1 | Cart review: line, quantity change, delivery fee by district, totals | PASS |
| E-2 | Checkout: COD only, unknown coupon refused, invalid phone refused with fields kept | PASS |
| E-2b | Refused checkout keeps the chosen delivery district | PASS |
| E-3 | Place the order (double click) → exactly one order | PASS |
| E-4 | Order record: owner, shop, prices, delivery, total, commission snapshot, payment status, stock | PASS |
| E-5 | Refresh, Back and reopening checkout do not create another order | PASS |
| E-6 | Order is in the customer's order history | PASS |
| E-7 | Order is in the seller's order list and dashboard count | PASS |
| E-8 | Test-mode notifications logged for customer and seller; none sent | PASS |
| F-1 | Seller opens the order; details match | PASS |
| F-2 | Confirm order | PASS |
| F-3 | Ship with courier, tracking and cash collector | PASS |
| F-4 | Deliver: commission posted, payment still pending until cash is recorded | PASS |
| F-5 | Record COD cash: prefilled amount is correct, over-amount refused, exact amount accepted | PASS |
| F-6 | Seller money page shows what the shop owes | PASS |
| G-1 | Customer sees status, timeline, items, delivery fee, total, seller and tracking | PASS |
| G-2 | Order persists after refresh, sign-out and sign-in in a clean browser | PASS |
| H-1 | Admin finds the order; totals, cash and commission shown | PASS |
| H-2 | Admin finance reconciles; shop owes LKR 499.00 | PASS |
| H-3 | Database reconciliation: ownership, totals, commission, no duplicates | PASS |
| H-4 | Admin records the shop's commission payment; balance settles | PASS |
| H-5 | Audit log and admin lists consistent | PASS |
| H-6 | Books still reconcile after all extra orders | PASS |
| N-1 | Non-approved seller cannot publish a product (page and direct request) | PASS |
| N-2 | Customer cannot buy a draft product | PASS |
| N-3 | Customer cannot buy a product hidden by an admin | PASS |
| N-4 | Out-of-stock product cannot be bought | PASS |
| N-5 | Invalid quantities cannot get past stock validation | PASS |
| N-6 | Customer (and guest) cannot open another customer's order | PASS |
| N-6b | After sign-out, the next person on the same browser cannot see the previous customer's orders | PASS |
| N-6c | Another customer cannot cancel this customer's order by forging the request | PASS |
| N-7 | Seller cannot open or change another seller's order | PASS |
| N-7b | Another seller cannot confirm this order by forging the request | PASS |
| N-8 | Seller cannot approve their own shop | PASS |
| N-9 | Customer cannot open any admin page or export | PASS |
| N-10a | The same checkout request sent twice (network retry) creates one order | PASS |
| N-10b | Placing from two open checkout tabs creates one order | PASS |
| X-1 | Seller editing a product does not undo stock sold meanwhile | PASS |
| X-2 | Order after a corrected typo goes to the district the customer chose | PASS |
| X-3 | Refused product form keeps the chosen category and visibility | PASS |
| M-1 | Phone: seller registers and submits a shop application | PASS |
| M-2 | Phone: admin opens the application, rejects it with a reason, seller sees the reason | PASS |
| M-3 | Phone: seller dashboard | PASS |
| M-4 | Phone: seller creates a product | PASS |
| M-5 | Phone: search | PASS |
| M-6 | Phone: product page and add to cart | PASS |
| M-7 | Phone: cart | PASS |
| M-8 | Phone: checkout and order placed | PASS |
| M-9 | Phone: order history through the menu | PASS |

Main order: ACR-261230-3KBPFB, LKR 9,980 + 400 delivery = LKR 10,380, commission LKR 499, settled to zero. After all checks the 60 orders were unique and added up, and the finance page showed "Everything matches".

## A5. Edge cases for the four fixes

| ID | Check | Result |
|---|---|---|
| R1-a | District survives five refusals and is saved (guest, desktop) | PASS |
| R1-b | District survives five refusals and is saved (guest, phone) | PASS |
| R1-c | District survives five refusals and is saved (signed in, desktop) | PASS |
| R1-d | District survives five refusals and is saved (signed in, phone) | PASS |
| R1-e | District survives a refusal caused by a changed delivery fee; the new fee is charged | PASS |
| R2-a | Two sizes: one sells while the seller restocks only the other | PASS |
| R2-b | Restocking an item that just sold is refused with the current number, saves nothing, then works | PASS |
| R2-c | Stock given back by a cancelled order survives an open edit page | PASS |
| R2-d | Two edit pages open: the older one cannot undo a stock change made in the newer one | PASS |
| R2-e | Ten orders arrive while the seller saves the same page ten times: no sold stock returns | PASS |
| R2-f | A stock change racing with orders is either refused or counted exactly | PASS |
| R2-g | A request without the opening stock number is refused | PASS |
| R3-a | Ten identical requests at once, signed in: one order, one stock deduction, one set of messages | PASS |
| R3-b | Ten identical requests at once, guest: one order | PASS |
| R3-c | The same request much later still answers with the first order | PASS |
| R3-d | Another customer or a guest sending a stolen key does not receive the first customer's order | PASS |
| R3-e | Last unit, five identical requests at once: all answered with the one order, stock 0 | PASS |
| R3-f | The answer is lost after the order is saved; pressing Place order again opens that order | PASS |
| R3-g | Three checkout tabs, all pressed: one order, every tab ends on it or on an empty cart | PASS |
| R3-h | Buying the same item again on purpose makes a second order | PASS |
| R3-i | Changing the cart after a refused order gives a new key, and the changed cart is what is ordered | PASS |
| R3-j | A missing or malformed key does not break checkout | PASS |
| R3-k | Answer lost, then the customer corrects the address and orders again: the new address is used or the customer is told | **FAIL** |
| R4-a | Signed-in order is never stored in the browser's order list | PASS |
| R4-b | Session lost without signing out: order, name, address and phone are hidden | PASS |
| R4-c | After sign-out: direct link, order list, Back button and checkout show nothing private | PASS |
| R4-d | The next account on the same browser sees nothing, and cannot cancel the order | PASS |
| R4-e | An order looked up by number and phone is forgotten at sign-out | PASS |
| R4-f | A guest keeps access to their own order until someone signs out on that browser | PASS |
| R4-g | A browser list saved before the fix, with a customer's order in it, no longer opens it | **FAIL** |

**R3-k: the first address is used after a lost answer.** The order was saved, but the connection dropped before the customer saw it. The customer reloaded, typed a different address and ordered again. They were shown the first order, with the old address, under "Thank you — order placed" and with no notice. Before the fix this made two orders. See defect 8.

**R4-g: remembered orders from before the fix.** A browser whose list already holds a signed-in customer's order can still open it while signed out, for up to 30 days or until someone signs out there. See defect 9.

## A6. Automated checks

Exit codes are from the commands themselves.

| Check | Command | Exit code | Result |
|---|---|---|---|
| Unit | `npm test` | 0 | 746 of 746, 72 files |
| Database | `npm run test:db` | 0 | 48 of 48, 3 files |
| End to end | `npm run test:e2e` | 0 | 1 of 1 |
| Lint | `npm run lint` | 0 | No problems |
| TypeScript | `npm run typecheck` | 0 | No problems |
| Production build | `npm run build` | 0 | Compiled |
| Migration on a fresh database | `npx prisma migrate deploy` | 0 | 17 applied |

An earlier note gave the first end-to-end run after the fixes as exit 0. That was the exit code of a logging command, and the test had failed. The cause was fixed then, and the result above is the test's own.

## A7. Phone and desktop, and corrections to the test scripts

The purchase journey passed at desktop size (1366 px) and phone size (390 and 360 px, no sideways scrolling). Defect 1 was also checked at both sizes.

Some checks failed first because of the scripts, and passed after these corrections. The expected results were not changed.
- **D-3:** the script read the page before the search results arrived (they appeared within 0.45 seconds). It now waits longer. E-1 failed only because D-3 had stopped the run.
- **N-5:** the script swapped the cart in browser storage without the new checkout key the app would make. It now behaves like the app. N-4 was repeated for the same reason.
- **R3-g to R3-j:** the script had not chosen a district. R3-g also shared a product with another check, looked too soon and then met a sold-out product. Run alone, it passed five rounds.

Pictures: [district kept after a refusal](e2e-marketplace-simulation/after-fixes/FIX1-district-kept.jpg), [the same on a phone](e2e-marketplace-simulation/after-fixes/FIX1-guest-phone.jpg), [order for Kandy](e2e-marketplace-simulation/after-fixes/FIX1-order-kandy.jpg), [stock change refused](e2e-marketplace-simulation/after-fixes/FIX2-stock-refused.jpg), [next account on a shared browser](e2e-marketplace-simulation/after-fixes/FIX4-shared-browser.jpg), [old address after a lost answer](e2e-marketplace-simulation/after-fixes/NEW-old-address-after-lost-answer.jpg), [order placed](e2e-marketplace-simulation/after-fixes/E3-order-placed.jpg), [admin finance](e2e-marketplace-simulation/after-fixes/H2-admin-finance.jpg), [phone cart](e2e-marketplace-simulation/after-fixes/M-cart.jpg), [phone checkout](e2e-marketplace-simulation/after-fixes/M-checkout.jpg), [phone order](e2e-marketplace-simulation/after-fixes/M-order-placed.jpg). All are in [after-fixes](e2e-marketplace-simulation/after-fixes/).

## A8. What remains

**Defects, not fixed here:** the shop application clears typed fields after a refusal (5), and search needs words in the exact order (7). The two gaps above (8 and 9) were fixed afterwards. Details are in the [defect report](E2E_MARKETPLACE_DEFECTS.md).

**Pilot requirements** from [COD_LAUNCH_QA_REPORT.md](../COD_LAUNCH_QA_REPORT.md). Production was not opened, so its settings are as recorded there on 22 December 2026.

| Requirement | Status |
|---|---|
| `CLOUDINARY_*` settings, for documents and product pictures | Outstanding |
| `PLATFORM_BANK_DETAILS`, so shops can pay plans and commission | Outstanding |
| Notify.lk and Resend settings, then `NOTIFICATIONS_MODE=live` | Outstanding |
| Back up Production and apply its missing migrations before the new code | Outstanding, now including this one |
| Every existing shop sets a delivery fee | Outstanding |
| Preview gets its own database and a new build | Outstanding |
| Tell shops about the 5% commission; terms, privacy and returns pages; a way for shops to accept the terms | Outstanding: no such pages exist in the app |
| Confirm the 7-day return window and how often shops settle | Owner decision |
| Password reset (T-27), sign-in limits (T-26), guest order limits (T-25) | Built since that report, not deployed; reset emails need the Resend settings |
| Real picture upload, SMS, email, Neon and real phones | Not tested |

The areas in Part B, section 18, are still not tested, except that a product with two sizes was used in R2-a.

## A9. Safety

Production and shared Preview were not contacted. Nothing was committed, pushed, merged or deployed, and no branch was created or changed. The application code was identical before and after this check (A1 to A9).

## A10. Follow-up: the two gaps fixed

Sections A1 to A9 show the results before this change. No database change was needed.

| Gap | Change | Result |
|---|---|---|
| R3-k, defect 8 | A repeat with different details opens the first order with a clear notice | PASS |
| R4-g, defect 9 | The browser's order list has a new name, so old lists are ignored | PASS |

Checked in the browser on a new local production build:

| ID | Check | Result |
|---|---|---|
| G8-a | Signed in: told the new address was not saved, cancelled the order, ordered again with the new address | PASS |
| G8-b | The same as a guest | PASS |
| G8-c | The same as a guest on a phone, no sideways scrolling | PASS |
| G8-d | Same details sent again: the normal thank-you, no notice | PASS |
| R3-a to R3-d, R3-f | Repeated checkouts, run again | PASS |
| R4-a to R4-g | Privacy checks, run again | PASS |
| H-6 | All 78 orders unique and adding up | PASS |

The first G8 run failed because the parallel checks counted each other's orders. The script now counts only its own customer's orders. The complete 80-check simulation was not repeated after this change; the end-to-end test was.

| Command | Exit code | Result |
|---|---|---|
| `npm test` | 0 | 748 of 748 |
| `npm run test:db` | 0 | 50 of 50 |
| `npm run test:e2e` | 0 | 1 of 1 |
| `npm run lint`, `npm run typecheck`, `npm run build` | 0 each | No problems |

Card payment was checked by unit tests only, because card checkout is locked. Pictures: [notice on desktop](e2e-marketplace-simulation/after-fixes/FIX8-notice-desktop.jpg), [notice on a phone](e2e-marketplace-simulation/after-fixes/FIX8-notice-phone.jpg).

---

# Part B: original simulation, before the fixes

Run on 29 December 2026 against commit `30f400b` (branch `main`), on a local computer only.
Defects are described in full in [E2E_MARKETPLACE_DEFECTS.md](E2E_MARKETPLACE_DEFECTS.md).

## Result

| | |
|---|---|
| Essential journey (all 14 stages) | **PASS**: it completed and never stopped |
| Checks | **72 PASS, 8 FAIL, 0 BLOCKED** (80 run), plus 11 areas NOT TESTED |
| Defects | 4 to fix before a pilot (2 High, 2 High/Medium), 3 smaller ones, plus minor observations |
| Ready for a real controlled pilot? | **No.** Fix defects 1–4 first, then complete the launch settings in [COD_LAUNCH_QA_REPORT.md](../COD_LAUNCH_QA_REPORT.md) |

| Stage | Result | Checks |
|---|---|---|
| New seller | PASS | A-1 |
| Shop application | PASS | A-2 to A-6 |
| Admin approval | PASS | B-1 to B-4 |
| Seller dashboard | PASS | B-4 to B-8 |
| Product creation | PASS | C-1 to C-4 |
| Product publication | PASS | C-5, C-6 |
| Public search | PASS | D-3, D-4 (D-4b, word order, fails) |
| Customer product discovery | PASS | D-1, D-2, D-5, D-6 |
| Cart | PASS | D-7, E-1 |
| Checkout | PASS | E-2 (E-2b, after a refused attempt, fails) |
| Order creation | PASS | E-3 to E-5, E-8 (N-10a and N-10b, repeated requests, fail) |
| Seller fulfilment | PASS | E-7, F-1 to F-6 |
| Customer order verification | PASS | E-6, G-1, G-2 |
| Admin financial verification | PASS | H-1 to H-6 |

A stage passes when the normal route works. The failures in brackets are faults beside that route.

**How it was run.** Scripts drove the real pages in Chromium. The database was read only to confirm what the pages had done; no record was inserted or edited by hand. Forged requests were used only in the negative tests.

## 1. Environment and database isolation

| Item | Evidence |
|---|---|
| Server | The project's own E2E harness (`e2e/start-server.mjs`) on `localhost:3100` |
| Database | New local database `acyncravers_sim_e2e` on `::1:5432`, chosen with the supported `E2E_DATABASE_URL` setting. The name was unused beforehand. It started with 0 shops, 0 orders and 1 user (the test admin) |
| PostgreSQL | 15.17 (Homebrew), local data folder, no foreign servers, not a replica |
| Shared Preview or Production | Not configured on this computer: `.env` points to `localhost`, and `.env.local` holds no database address |
| Network | The server connected only to local addresses. The browser blocked every address except `localhost`; it blocked only homepage pictures from `cdn.21st.dev` |
| Messages | `NOTIFICATIONS_MODE=test`: 52 messages were logged, none sent |
| Payments | No PayHere keys. Cash on delivery only |
| Pictures | Cloudinary uploads were simulated in the browser; the server's signature check still ran |
| Other local databases | `acyncravers` and `acyncravers_catalogue` were compared before and after: unchanged |

| ID | Check | Result |
|---|---|---|
| ENV-1 | Server and script use the dedicated local database, starting empty of shops/orders | PASS |

The simulation database has been kept as evidence. It can be dropped when no longer needed.

## 2. Test accounts and roles

All are throwaway accounts. Passwords are not recorded here.

| Account | Role | Used for |
|---|---|---|
| `e2e.seller@example.test` | Customer, then seller after approval | Main shop, "E2E Festival Gear" |
| `e2e.customer@example.test` | Customer | Main purchase |
| `e2e-admin@example.com` | Admin (created by the project's test setup) | Approval, payments, finance |
| `e2e.seller2@example.test` | Approved seller | "E2E Other Shop", access tests |
| `e2e.seller3@example.test` | Rejected applicant | "E2E Phone Shop", phone tests |
| `e2e.customer2@example.test`, `e2e.customer3@example.test` | Customers | Access and shared-browser tests |

## 3. Seller registration

| ID | Check | Result |
|---|---|---|
| A-1 | New seller registers through /sign-up | PASS |

The account was created as a customer, with a hashed password.

## 4. Shop application

| ID | Check | Result |
|---|---|---|
| A-2 | Application form rejects incomplete and invalid input | PASS |
| A-3 | Complete application is submitted and saved | PASS |
| A-4 | Status is PENDING review and survives a reload | PASS |
| A-5 | Pending seller cannot open any seller page | PASS |
| A-6 | Pending shop is not public (direct URL, search, shop filter) | PASS |

The shop was saved with one document. While it was pending, 7 seller pages all led to "forbidden". A-2 passed because bad input was refused with a clear message, but the refusal also clears the typed fields (defect 5).

## 5. Admin approval

| ID | Check | Result |
|---|---|---|
| B-1 | Admin signs in through the normal sign-in page | PASS |
| B-2 | Application is in the admin queue and opens with the submitted details | PASS |
| B-3 | Admin approves; status changes with an audit record | PASS |
| B-4 | Seller sees the approval and can open the dashboard | PASS |
| B-5 | Approved shop without a plan is still hidden, and cannot add products | PASS |
| B-6 | Seller submits a bank slip for the Basic plan | PASS |
| B-7 | Admin verifies the slip; subscription becomes active for one month | PASS |
| B-8 | Shop is public once approved and subscribed | PASS |
| B-9 | Second seller approved through the admin UI (setup for N-7) | PASS |

Approval alone does not let a shop sell. It also needs a paid plan (B-5 to B-7) and a delivery fee (C-1). Both rules were followed, not bypassed.

## 6. Product creation and publication

| ID | Check | Result |
|---|---|---|
| C-1 | Seller sets delivery fees (needed before orders) | PASS |
| C-2 | Product form refuses an invalid price | PASS |
| C-3 | Seller creates the product as a draft with image, price and stock | PASS |
| C-4 | Draft product is not public (direct URL, search, shop page) | PASS |
| C-5 | Seller publishes by switching Draft to Active; no admin approval step exists | PASS |
| C-6 | Published product page, shop page and search all show it | PASS |

Product: "E2E Holographic Festival Backpack", LKR 4,990, stock 5, Accessories, one picture. The app has no admin product-approval step: the seller publishes, and an admin can hide a product later (N-3).

## 7. Marketplace search and discovery

| ID | Check | Result |
|---|---|---|
| D-0 | Seller signs out | PASS |
| D-1 | Separate new customer registers | PASS |
| D-2 | Homepage loads and shows the product | PASS |
| D-3 | Full-name search from the shop search box | PASS |
| D-4 | Partial name, keyword and case variants | PASS |
| D-4b | Words in a different order still find the product | **FAIL** |
| D-5 | Product page: name, description, price, image, stock, shop | PASS |
| D-6 | Shop page lists the product; direct URL opens it | PASS |
| D-7 | Quantity is capped at stock and product goes into the cart | PASS |

A misspelling ("holografic") and a nonsense word found nothing, as expected of the current search.

## 8. Cart and checkout

| ID | Check | Result |
|---|---|---|
| E-1 | Cart review: line, quantity change, delivery fee by district, totals | PASS |
| E-2 | Checkout: COD only, unknown coupon refused, invalid phone refused with fields kept | PASS |
| E-2b | Refused checkout keeps the chosen delivery district | **FAIL** |

Delivery was LKR 400 normally and LKR 650 to Jaffna, and the totals followed the district.

## 9. Order creation and payment

| ID | Check | Result |
|---|---|---|
| E-3 | Place the order (double click) → exactly one order | PASS |
| E-4 | Order record: owner, shop, prices, delivery, total, commission snapshot, payment status, stock | PASS |
| E-5 | Refresh, Back and reopening checkout do not create another order | PASS |
| E-6 | Order is in the customer's order history | PASS |
| E-7 | Order is in the seller's order list and dashboard count | PASS |
| E-8 | Test-mode notifications logged for customer and seller; none sent | PASS |

| Order ACR-261229-FU6JXZ | |
|---|---|
| Items | 2 × LKR 4,990.00 = LKR 9,980.00 |
| Delivery (Colombo) | LKR 400.00 |
| Total | LKR 10,380.00 |
| Commission (5% of items) | LKR 499.00 |
| Payment | Cash on delivery, pending when placed |
| Stock | 5 → 3 |

## 10. Seller fulfilment

| ID | Check | Result |
|---|---|---|
| F-1 | Seller opens the order; details match | PASS |
| F-2 | Confirm order | PASS |
| F-3 | Ship with courier, tracking and cash collector | PASS |
| F-4 | Deliver: commission posted, payment still pending until cash is recorded | PASS |
| F-5 | Record COD cash: prefilled amount is correct, over-amount refused, exact amount accepted | PASS |
| F-6 | Seller money page shows what the shop owes | PASS |

Payment stayed pending after delivery until the seller recorded the cash. More than LKR 10,380 was refused.

## 11. Customer order history

| ID | Check | Result |
|---|---|---|
| G-1 | Customer sees status, timeline, items, delivery fee, total, seller and tracking | PASS |
| G-2 | Order persists after refresh, sign-out and sign-in in a clean browser | PASS |

## 12. Admin financial verification

| ID | Check | Result |
|---|---|---|
| H-1 | Admin finds the order; totals, cash and commission shown | PASS |
| H-2 | Admin finance reconciles; shop owes LKR 499.00 | PASS |
| H-3 | Database reconciliation: ownership, totals, commission, no duplicates | PASS |
| H-4 | Admin records the shop's commission payment; balance settles | PASS |
| H-5 | Audit log and admin lists consistent | PASS |
| H-6 | Books still reconcile after all extra orders | PASS |

The finance page showed "Everything matches". The shop owed LKR 499.00, which settled to zero once the admin recorded the commission payment.

## 13. Negative tests

| ID | Check | Result |
|---|---|---|
| N-1 | Non-approved seller cannot publish a product (page and direct request) | PASS |
| N-2 | Customer cannot buy a draft product | PASS |
| N-3 | Customer cannot buy a product hidden by an admin | PASS |
| N-4 | Out-of-stock product cannot be bought | PASS |
| N-5 | Invalid quantities cannot get past stock validation | PASS |
| N-6 | Customer (and guest) cannot open another customer's order | PASS |
| N-6b | After sign-out, the next person on the same browser cannot see the previous customer's orders | **FAIL** |
| N-6c | Another customer cannot cancel this customer's order by forging the request | PASS |
| N-7 | Seller cannot open or change another seller's order | PASS |
| N-7b | Another seller cannot confirm this order by forging the request | PASS |
| N-8 | Seller cannot approve their own shop | PASS |
| N-9 | Customer cannot open any admin page or export | PASS |
| N-10a | The same checkout request sent twice (network retry) creates one order | **FAIL** |
| N-10b | Placing from two open checkout tabs creates one order | **FAIL** |

Refused quantities: 6, 20, 21, 999, 0, −1, 1.5, "2", empty, and two lines of 3. For N-1, N-5 and N-7b, a matching valid request was also sent and accepted, which shows the refusals were genuine.

Extra checks made while investigating defects:

| ID | Check | Result |
|---|---|---|
| X-1 | Seller editing a product does not undo stock sold meanwhile | **FAIL** |
| X-2 | Order after a corrected typo goes to the district the customer chose | **FAIL** |
| X-3 | Refused product form keeps the chosen category and visibility | **FAIL** |

## 14. Desktop and mobile

Phases A to H ran at desktop size. The phone checks below ran at phone size, and pages did not scroll sideways at 390 or 360 pixels wide.

| ID | Check | Result |
|---|---|---|
| M-1 | Phone: seller registers and submits a shop application | PASS |
| M-2 | Phone: admin opens the application, rejects it with a reason, seller sees the reason | PASS |
| M-3 | Phone: seller dashboard | PASS |
| M-4 | Phone: seller creates a product | PASS |
| M-5 | Phone: search | PASS |
| M-6 | Phone: product page and add to cart | PASS |
| M-7 | Phone: cart | PASS |
| M-8 | Phone: checkout and order placed | PASS |
| M-9 | Phone: order history through the menu | PASS |

## 15. Automated tests

| Suite | Before | After |
|---|---|---|
| Unit | PASS, 738 of 738 | PASS, 738 of 738 |
| Database | PASS, 43 of 43 | PASS, 43 of 43 |
| End to end | PASS, 1 of 1 | PASS, 1 of 1 |
| Local production build (includes type checking) | Not run | PASS |

Lint was not run. The existing suites pass despite the defects below, so they do not cover these cases.

## 16. Screenshots

All are in [e2e-marketplace-simulation](e2e-marketplace-simulation/).

| Stage | Pictures |
|---|---|
| Application and approval | [under review](e2e-marketplace-simulation/A3-under-review.jpg), [admin view](e2e-marketplace-simulation/B3-admin-application.jpg), [approved](e2e-marketplace-simulation/B5-seller-approved.jpg), [plan](e2e-marketplace-simulation/B8-subscription.jpg), [bank slip](e2e-marketplace-simulation/B9-admin-slip.jpg) |
| Product | [form](e2e-marketplace-simulation/C2-product-form.jpg), [list](e2e-marketplace-simulation/C3-product-list.jpg), [search](e2e-marketplace-simulation/D2-search.jpg), [product page](e2e-marketplace-simulation/D3-product.jpg) |
| Purchase | [cart](e2e-marketplace-simulation/E1-cart.jpg), [order placed](e2e-marketplace-simulation/E3-order-placed.jpg), [history](e2e-marketplace-simulation/E4-order-history.jpg) |
| Fulfilment | [seller order](e2e-marketplace-simulation/F1-seller-order.jpg), [cash recorded](e2e-marketplace-simulation/F3-cash-recorded.jpg), [customer view](e2e-marketplace-simulation/G1-customer-order.jpg) |
| Finance | [order](e2e-marketplace-simulation/H1-admin-order.jpg), [finance](e2e-marketplace-simulation/H2-admin-finance.jpg), [shop ledger](e2e-marketplace-simulation/H3-admin-shop-ledger.jpg) |
| Defects and negative tests | [district changed](e2e-marketplace-simulation/DEF1-checkout-after-refusal.jpg), [order with wrong district](e2e-marketplace-simulation/DEF-wrong-district-order.jpg), [shared browser](e2e-marketplace-simulation/DEF-shared-browser-orders.jpg), [sold out](e2e-marketplace-simulation/N4-soldout-checkout.jpg) |
| Phone | [application](e2e-marketplace-simulation/M-application.jpg), [admin](e2e-marketplace-simulation/M-admin-application.jpg), [dashboard](e2e-marketplace-simulation/M-seller-dashboard.jpg), [new product](e2e-marketplace-simulation/M-product-new.jpg), [search](e2e-marketplace-simulation/M-search.jpg), [product](e2e-marketplace-simulation/M-product.jpg), [cart](e2e-marketplace-simulation/M-cart.jpg), [checkout](e2e-marketplace-simulation/M-checkout.jpg), [orders](e2e-marketplace-simulation/M-orders.jpg) |

## 17. Failures and defects

| Failed check | Expected | Actual | Defect |
|---|---|---|---|
| E-2b | District stays Colombo after a refused checkout | Changed to Ampara | 1 |
| X-2 | Order saved for Kandy | Order ACR-261229-SPNAZC saved for Ampara | 1 |
| X-1 | Stock stays 3 after the seller edits the description | Stock went back to 5 | 2 |
| N-10a | Same request sent twice: 1 order, stock 9 | 2 orders, stock 8 | 3 |
| N-10b | Two open checkout tabs: 1 order, stock 9 | 2 orders, stock 8 | 3 |
| N-6b | Previous customer's orders hidden after sign-out | Order, address and phone visible | 4 |
| X-3 | Category and visibility kept after a refused save | Reset to "Choose…" and "Draft" | 6 |
| D-4b | "backpack holographic" finds the product | Nothing found | 7 |

Defect 5 was seen during A-2 and has no check of its own. No fix was made.

**Reruns.** A-6, D-3, D-5, E-2 and N-6 first failed because of mistakes in the test scripts and passed once those were corrected (the first E-2 failure also exposed defect 1). N-6b first passed wrongly, because that browser had never placed an order; done properly, it fails. The tables show final results.

## 18. Not tested

| Area | Status | Why |
|---|---|---|
| Real picture uploads to Cloudinary | NOT TESTED | No keys; simulated |
| Card payment through PayHere | NOT TESTED | No keys; switched off in the app |
| Real SMS and email delivery | NOT TESTED | Not allowed; test mode used |
| Live Production or Preview site | NOT TESTED | Not allowed |
| Google sign-in | NOT TESTED | Needs an outside service |
| Real phones and browsers other than Chromium | NOT TESTED | Phone size was emulated |
| Applying a valid coupon | NOT TESTED | Only an unknown code was tried |
| Products with sizes or colours | NOT TESTED | One simple product was used |
| Returns and refunds | NOT TESTED | Outside this journey |
| Cash collected by the platform or courier | NOT TESTED | Only seller-collected cash was used |
| Free delivery above LKR 20,000 | NOT TESTED | The setting was saved, but no order reached it |

## 19. Safety confirmation

- Production and shared Preview were not contacted: no connection to either existed in this setup.
- No real customer, seller, shop, order or payment record was touched.
- No real email, SMS, payment or purchase was made.
- Nothing was committed, pushed, merged or deployed. The branch and commit are unchanged.
- No application code, test or setting was changed. Only files in `docs/testing/` were added.
