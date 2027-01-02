# Audit log

What was inspected, tested and found, so that no session repeats it. Work to do is in [TASK.md](TASK.md); the rules for using this file are in [CLAUDE.md](CLAUDE.md#audits-and-issues).

**Never written here (public repository):** secrets, customer data, details of open security weaknesses. Those findings get a neutral title and a task; the details stay with the owner.

**Audit status:** `COMPLETED` for its stated scope only · `PARTIALLY_COMPLETED` · `BLOCKED` · `NEEDS_REVIEW`
**Area state:** `PASSED` inspected, nothing open · `FIXED` found, fixed and verified · `UNVERIFIED` fixed or built, not proven · `OPEN` known issue, has a task · `NOT INSPECTED`

## 1. Coverage by area

Start here. Skip an area whose files have not changed since its last check: `git diff --stat <commit>.. -- <paths>`.

| Area | Main paths | State | Last check | Not covered, or open |
|---|---|---|---|---|
| Sign-in, sign-up, roles | `src/lib/auth`, `src/auth*.ts`, `src/proxy.ts` | OPEN | AUD-012, AUD-008 (proxy), AUD-001, AUD-004 | TASK-020. Google sign-in and session expiry NOT INSPECTED |
| Attempt limits | `src/lib/rate-limit` | FIXED | AUD-004 | — |
| Shop application and approval | `src/lib/vendors` | FIXED | AUD-003, AUD-004 | Real document upload UNVERIFIED: TASK-009 |
| Plans and bank slips | `src/lib/subscriptions` | FIXED | AUD-017, AUD-011, AUD-003 | Cards never run against PayHere: TASK-026 |
| Products and stock | `src/lib/products` | FIXED | AUD-010 (forms), AUD-003 | — |
| Storefront, search, status codes | `src/lib/storefront`, `src/lib/search.ts` | FIXED | AUD-018, AUD-015 (admin lists), AUD-008, AUD-004 | — |
| Cart, checkout, orders | `src/lib/checkout`, `src/lib/orders` | FIXED | AUD-003 | — |
| Commission, ledger, returns | `src/lib/finance`, `src/lib/returns` | PASSED | AUD-002 | Money rules to confirm: TASK-014 |
| Coupons | `src/lib/coupons` | PASSED | AUD-002 | A valid code in the browser: NOT INSPECTED |
| Rentals and bookings | `src/lib/rentals`, `src/lib/bookings` | UNVERIFIED | AUD-010 (forms), AUD-008 (pages open) | No audit of the booking journey. TASK-026 |
| Events, Lost & Found | `src/lib/events`, `src/lib/lost-found` | UNVERIFIED | AUD-004 (search, dates) | Real photos: TASK-009 |
| Card payments | `src/lib/payhere` | UNVERIFIED | AUD-002 (live lock, signature unit tests) | Never run against PayHere: TASK-026 |
| SMS and email | `src/lib/notifications` | UNVERIFIED | AUD-004 (test mode) | Never sent for real: TASK-010 |
| Uploads | `src/lib/uploads` | UNVERIFIED | AUD-004 | Never run against Cloudinary: TASK-009 |
| Security headers | `src/lib/security`, `next.config.ts` | OPEN | AUD-004 | Content policy only reports: TASK-019 |
| Packages | `package-lock.json` | FIXED | AUD-006 | Repeats weekly on GitHub once pushed |
| Migrations | `prisma/migrations` | PASSED locally | AUD-004 | Hosted rehearsal: TASK-008 |
| CI and deploy workflows | `.github/workflows` | UNVERIFIED | AUD-009 (documents only) | The checks and the package check passed on GitHub since they changed. The deploy workflow has never run |
| Hosting settings and domain | Vercel, DNS | OPEN | AUD-007 | TASK-008 to TASK-012 |
| Accessibility | `src/components` | UNVERIFIED | AUD-001, AUD-004 | Contrast and screen readers NOT INSPECTED |
| Performance | — | OPEN | AUD-001 | TASK-022; load: TASK-023 |
| Safari, Firefox, real phones | — | NOT INSPECTED | — | TASK-023, TASK-017 |
| Local databases and their commands | `src/lib/local-database.mjs`, `prisma.config.ts`, `tests/db`, `e2e`, `scripts/demo` | FIXED within limits | AUD-020, AUD-019 | Another `--config` file typed by hand, and other tools: [limits](docs/testing/DOCKER_FREE_MIGRATION_REPORT.md#limits-what-is-not-protected). Versions differ: TASK-082 |
| Demo site on hosted Supabase | `scripts/demo` | UNVERIFIED | AUD-005 (local only) | TASK-071 |

## 2. Audits

Newest first. Entries before AUD-006 were written on 2027-01-02 from the linked reports; their checks were not repeated.

### AUD-020 — Ways around the database checks · COMPLETED
- **Date, source:** 2027-01-02, AUD-019's source after a review by the owner's request. **Task:** TASK-081.
- **Scope:** every way to point a command that erases data at another database: address forms, options, settings files, tunnels, and the demo reset.
- **Found:** `--url`, and `--config` between the command words, went past the check; `db execute` was not covered; a tunnel looked local; `demo:reset` accepted a database without users. No database was harmed.
- **Fixed and verified:** each has a regression test with made-up connections; a relay to a real local server is refused.
- **Not closed:** another `--config` file typed by hand, and tools outside this project. Full list: [report](docs/testing/DOCKER_FREE_MIGRATION_REPORT.md#limits-what-is-not-protected).
- **Not covered:** a hosted demo, and a real `demo:reset` since the change. The check on GitHub's own servers passed later, on 2027-01-03 (`b47c9b0`).

### AUD-019 — Docker and local databases · COMPLETED
- **Date, source:** 2027-01-02, `6bcc212` plus MIG-010 and TASK-081. **Task:** TASK-081. Detail: [report](docs/testing/DOCKER_FREE_MIGRATION_REPORT.md).
- **Scope:** every use of Docker in the repository, and every command that can erase a database. Nothing hosted was read.
- **Checks:** all suites and the whole demo cycle with Docker closed; each refusal tried through the real command.
- **Found:** commands that could erase a database did not all check which one. The demo server did not start in a shell without a language setting. Fixed, but the database checks were **incomplete** → AUD-020.
- **Not covered:** Neon's PostgreSQL version → TASK-082. Docker's own list of this project's container, because its engine was not started.

### AUD-018 — Phone numbers in admin search · COMPLETED
- **Date, source:** 2027-01-02, the source of AUD-017 plus TASK-079. **Task:** TASK-079.
- **Scope:** the admin searches that look in phone numbers: orders and users.
- **Checks:** 24 tests on the real pages and 2 unit tests; the `07…` forms failed before. In Chromium on a production build at 360 and 1280 px.
- **Fixed and verified:** a number is found typed as `07…`, `94…` or `+94…`, with spaces or dashes, in part, or beside a name. Another number is not found. Text is still searched as typed too, so nothing found before is lost.

### AUD-017 — Card checkouts started at the same moment · COMPLETED
- **Date, source:** 2027-01-02, `cdb8660` plus TASK-072, 006, 073, 075, 077 and 078. **Task:** TASK-078.
- **Scope:** `startPayhereCheckout` and `submitBankSlip` when they meet each other or a payment confirmation. Card payments are off for real customers, so nobody was affected.
- **Checks:** 6 tests on a real Postgres database; the 5 written before the fix all failed.
- **Found:** five checkouts together made five unpaid subscriptions; a checkout beside a slip left two; a payment confirmed meanwhile had its plan overwritten, by a checkout or by a slip. **Fixed and verified:** one subscription, the slip's plan is kept, and a plan just paid is never changed. Real confirmations and checkouts ran together 10 times without blocking each other.
- **Not covered:** PayHere itself (TASK-026); an admin approving a slip at the same moment (same lock, no test).

### AUD-016 — Cart total and "Sell with us" text · COMPLETED
- **Date, source:** 2027-01-02, `cdb8660` plus TASK-072, 006, 073, 075 and 077. **Task:** TASK-077 (DEF-019, DEF-021).
- **Scope:** the totals in the cart and at checkout while an item has a problem; `/become-a-vendor` for an approved shop.
- **Checks:** 6 component and 4 database tests; with the fixes switched off, 5 of the 10 fail. In Chromium on a production build at 360 and 1280 px: item sold out, too few left, fixed with one click, and a shop with a running plan.
- **Verified:** no total and no order while a problem is open, and the right total after it is fixed. A shop with a running plan is not told to choose one.
- **Found:** the message for dropped cart lines planned in T-34 was never built → TASK-080.
- **Not covered in the browser:** an item no longer for sale, and a shop without a delivery fee (same code path).

### AUD-015 — Search in admin lists · COMPLETED
- **Date, source:** 2027-01-02, `cdb8660` plus TASK-072, 006, 073 and 075. **Task:** TASK-075.
- **Scope:** the six admin lists with a search box: products, rentals, Lost & Found, users, orders, reviews.
- **Checks:** 25 tests render the real pages on Postgres; 18 failed before the fix. In Chromium on a production build: products, orders and users at 360 and 1280 px.
- **Found:** the whole text was searched as one phrase. **Fixed and verified:** words match in any order and across fields, and all are needed.
- **Side finding:** a phone number typed as `07…` finds nothing; it was so before → TASK-079, fixed.

### AUD-014 — Database driver warning · COMPLETED
- **Date, source:** 2027-01-02, same source as AUD-013; no code changed. **Task:** TASK-074.
- **Checks:** a trace of the warning in the browser test, and a count of overlapping statements for six kinds of read inside a transaction on the local test database (`pg` 8.23.1, Prisma 7.10.1).
- **Found:** the warning appears only when one read loads three or more relations; Prisma sends those queries together. The suspected `Promise.all` in `src/lib/products/actions.ts` is not a cause: Prisma runs it one query after the other. Recorded in [KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md).
- **Not covered:** which read warns first in the browser test. `partSelect` in `src/lib/returns/actions.ts` has that shape and is on its path.

### AUD-013 — Test suites on a busy computer · COMPLETED
- **Date, source:** 2027-01-02, `cdb8660` plus TASK-072, TASK-006 and TASK-073. **Task:** TASK-073.
- **Scope:** how the browser and database suites are run. No test step or check was removed or changed.
- **Found:** the test of parallel password resets passed the 5 s limit in 2 of 2 runs on a loaded computer (load above 40). The browser test ran on `next dev`, whose cache had grown to 1.7 GB.
- **Fixed and verified:** 30 s limit for database tests, and a production build for the browser test. Both suites then passed three times in a row; the database runs had lint and the type check beside them.
- **Later the same day:** one unit test passed the 5 s limit at a load of 54, so unit tests now get 30 s too; all passed at a load of 43.
- **Not covered:** unit test files that never start when the computer is overloaded. Seen once (section 4), not reproduced. As a precaution `npm test` now starts at most 4 workers instead of 7 on the owner's computer; 900 of 900 passed in two runs, in about the same time. That this prevents it is not proven; repeat `npm test` alone if it happens.

### AUD-012 — Sign-in pages while signed in · COMPLETED
- **Date, source:** 2027-01-02, `cdb8660` plus TASK-072 and TASK-006. **Task:** TASK-006 (DEF-017).
- **Scope:** `/sign-in` and `/sign-up`, the callback address check, sessions ended by a password reset.
- **Checks:** unit tests of the proxy; Chromium on a production build as customer, shop and admin: both pages, a callback, five unsafe callbacks, a callback to the page itself, sign-out and sign-in again, Back, and an ended session.
- **Fixed and verified:** signed-in people go to the page they came for or to their own area; signed-out people and ended sessions see the form. The shared callback check now also refuses addresses that only leave the site once a browser tidies them up; no earlier use of it was affected.
- **Not covered:** Google sign-in, session expiry by age, a role changed while signed in (unit test only).

### AUD-011 — Bank slips sent at the same moment · COMPLETED
- **Date, source:** 2027-01-02, `cdb8660` plus TASK-072. **Task:** TASK-072.
- **Scope:** `submitBankSlip` only.
- **Checks:** five slips sent together on a real Postgres database for a first plan, a renewal, a plan not paid yet and a plan that ran out; a new slip after a rejection.
- **Found:** before the fix 3 to 5 of the 5 were accepted. **Fixed and verified:** exactly one is saved, the others are told a slip is waiting.
- **Also seen:** the card checkout has the same kind of unlocked check → TASK-078, fixed.
- **Not covered:** an admin approving a slip while another is being sent (handled in the code, no test); slips already stored twice on a hosted database (not looked at).

### AUD-010 — Refused saves in forms · COMPLETED
- **Date, source:** 2027-01-02, `36bb91e` plus TASK-005. **Task:** TASK-005.
- **Scope:** every form with typed or chosen input that did not already guard against React's reset. Forms fixed earlier (checkout, product, event, Lost & Found post and reply, shop application, `ActionForm`) were not tested again one by one.
- **Checks:** a component test fills every field and has the save refused twice, 22 cases; coupon, category and plan forms also after a successful save. With the fix switched off, 24 of 25 tests fail. In Chromium on a production build, with real refusals: sign-in, category, coupon and rental, the last three also at 360 and 1280 px.
- **Found:** far more than the three forms suspected. Rental visibility and coupon type went back to their first option while another was chosen; the plan on a bank slip, the cash collector on an order, and typed fields in most other forms were reset or wiped. **Fixed and verified.** Booking requests already passed. Order lookup sends typed values back from its real action, so it was probably safe before; that was read in the code, not tested.
- **Not covered:** choices inside a rental's booking journey beyond its forms (section 5).

### AUD-009 — Audit baseline · COMPLETED
- **Date, source:** 2027-01-02, `a378c90` plus uncommitted TASK-002 to TASK-004.
- **Scope:** every audit and test report in the repository, [KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) and TASK.md, to find findings without a task. Code was read only to confirm the ones below. **This was not a new audit of the application.**
- **Findings:** two slips sent at once can both wait for approval → TASK-072 · admin lists search for the exact phrase only → TASK-075, fixed · database driver warning → TASK-074, explained in AUD-014 · two notes were out of date (the 404 limit, and the order lookup, which has had an attempt limit since T-25) → corrected.
- **Not turned into tasks:** the product limits listed in KNOWN_ISSUES.md. They are recorded choices or missing features, not faults.
- **Next:** see section 5.

### AUD-008 — Pages that do not exist · COMPLETED
- **Date, source:** 2027-01-02, `a378c90` plus TASK-004. **Task:** TASK-004.
- **Scope:** HTTP status of shop, product, category, event and rental pages; `src/proxy.ts`.
- **Checks:** production build on a throwaway local database with visible, hidden and draft records: 49 requests, including search bots, HEAD, in-site navigation and the protected areas. The 404 page opened in a browser, and links on it worked.
- **Found:** missing pages answered 200 (DEF-015). **Fixed and verified:** all five types answer 404, real pages 200.
- **Side findings:** the browser and database tests can fail when the computer is busy → TASK-073, fixed. The owner's local database lacks recent migrations (known, in PROGRESS.md).

### AUD-007 — Launch settings · PARTIALLY_COMPLETED
- **Date, source:** 2027-01-01, live site `e6cc496`. Login check of Preview repeated 2027-01-02. **Task:** TASK-003.
- **Scope:** Vercel project, setting names, DNS, public pages. Read-only; no secret value was read.
- **Passed:** Singapore region, no seed or test keys on Vercel, the daily job refuses strangers, Preview addresses ask for a login.
- **Open:** missing settings and domain → TASK-008 to TASK-012. **Not inspected:** the hosted database, setting values, a real run of the daily job. Detail: [LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md).

### AUD-006 — Package advisories · COMPLETED
- **Date, source:** 2027-01-01, `a378c90` plus TASK-002. **Task:** TASK-002.
- **Scope:** `npm audit` on the whole lockfile.
- **Found:** 9 advisories in shipped packages (1 critical, 4 high, 4 moderate), 2 in development tools. **Fixed and verified:** 0 left.
- **Repeat when:** the lockfile changes, or the weekly check reports something.

### AUD-005 — Demo site · PARTIALLY_COMPLETED
- **Date, source:** 2027-01-01, `051179e` plus the work committed as `cd20784`. **Scope:** demo isolation and setup, local only. Nothing hosted was tested → TASK-071. Detail: [report](docs/testing/SUPABASE_DEMO_SETUP_REPORT.md).

### AUD-004 — Production readiness · PARTIALLY_COMPLETED
- **Date, source:** 2027-01-01, `b799fa8` plus the work committed as `051179e`.
- **Scope:** known defects, search, dates, robots and sitemap, upload limits, headers, migrations (local rehearsal), setting names, 16 public pages at four widths.
- **Result:** the code findings were fixed and verified, except those in the coverage table. Security items are kept private → TASK-007, TASK-015.
- **Not inspected:** real services, hosted database, load, Safari, Firefox, real phones. Detail: [report](docs/testing/PRODUCTION_REMEDIATION_REPORT.md).

### AUD-003 — Seller to customer simulation · COMPLETED
- **Date, source:** 2026-12-29 on `30f400b`, repeated 2026-12-30 after the fixes committed as `ca38888`.
- **Scope:** application, approval, plan, product, search, cash-on-delivery order, delivery, cash record; desktop and phone size; simulated uploads.
- **Result:** 72 of 80 checks passed, then 79. All nine defects are now fixed and verified: [defects](docs/testing/E2E_MARKETPLACE_DEFECTS.md). Same cause in other forms → TASK-005, fixed. Two layout remarks → TASK-076.
- **Not inspected:** returns, valid coupons, cash collected by a courier, free delivery. Detail: [simulation](docs/testing/E2E_MARKETPLACE_SELLER_TO_CUSTOMER_SIMULATION.md).

### AUD-002 — Cash-on-delivery accounting · COMPLETED
- **Date, source:** 2026-12-22, the branch later merged as `12dff71`. **Scope:** order parts, commission, cash, ledger, cancellations, returns, delivery fees, reports, live card lock.
- **Result:** all passed. Launch blockers it lists → TASK-008 to TASK-014. Detail: [report](docs/COD_LAUNCH_QA_REPORT.md).

### AUD-001 — Full QA audit · PARTIALLY_COMPLETED
- **Date, source:** 2026-12-01, `2bc8276`, read-only on the live site and the code.
- **Result:** 110 cases: 63 passed, 28 failed, 12 blocked, 7 not tested. 22 defects, followed up in section 3.
- **Not inspected:** anything that writes data, and the admin area. AUD-002 and AUD-003 covered much of that later, locally. Detail: [report](docs/QA_FULL_AUDIT_REPORT.md).

## 3. Findings of AUD-001 and where they ended

"Fixed" means in the code on `main` and tested. The live site is older and has none of it until TASK-016.

| Finding | State | Work |
|---|---|---|
| DEF-001 Preview and Production shared a database | OPEN | TASK-008 |
| DEF-002 Shops cannot pay a subscription | OPEN | TASK-011, TASK-026 |
| DEF-003 No attempt limits | FIXED | T-25 |
| DEF-004 Guest orders could lock up stock | FIXED | T-26 |
| DEF-005 Security headers | Headers FIXED, content policy OPEN | T-24, TASK-019 |
| DEF-006 Password reset, email verification | Reset FIXED, verification OPEN | T-27, TASK-020 |
| DEF-007 | Number never used | — |
| DEF-008 Preview public and indexable | FIXED, login verified in AUD-007 | T-31 |
| DEF-009 Test data on the live site | OPEN | TASK-016 |
| DEF-010, DEF-014 Home page jump, outside pictures | OPEN | TASK-022 |
| DEF-011 No automatic checks | FIXED; protecting `main` OPEN | T-23, TASK-018 |
| DEF-012 Records deleted with an account | OPEN | TASK-021 |
| DEF-013 Upload signing too wide | FIXED, UNVERIFIED on a real account | T-33, TASK-009 |
| DEF-015 Missing pages answered 200 | FIXED | TASK-004 |
| DEF-016 No robots or sitemap | FIXED | T-31 |
| DEF-017 Sign-in page while signed in | FIXED | TASK-006 |
| DEF-018 Documents out of date | FIXED | TASK-001, TASK-003 |
| DEF-019 Cart total | FIXED; message for dropped lines not built | T-34, TASK-077, TASK-080 |
| DEF-021 "Sell with us" text | FIXED | T-34, TASK-077 |
| DEF-020 Date format | FIXED | T-34 |
| DEF-022 Accessibility gaps | FIXED | T-35 |
| DEF-023 Header too wide on phones | FIXED | T-29 |

## 4. Test results

An old pass is history, not proof: it holds only while the source, packages and environment it covers are unchanged.

| Date | Source | Suite (command) | Passed | Failed | Skipped | Notes |
|---|---|---|---|---|---|---|
| 2027-01-03 | `b47c9b0` | GitHub checks: database job, run again | 130 | 0 | 1 | Passed unchanged. Skipped: the relay test, which can't apply there |
| 2027-01-03 | `b47c9b0` | GitHub checks: lint, types, unit, build, browser | All | 0 | 0 | 931 unit tests. The database job hung in its setup step and was stopped by its time limit before any test; cause unknown |
| 2027-01-02 | + AUD-020 fixes | Browser (`npm run test:e2e`), demo journey | 2 | 0 | 0 | On a temporary server and a copy of the project; no existing database used |
| 2027-01-02 | + AUD-020 fixes | Database (`npm run test:db`) | 131 | 0 | 0 | 2 new; temporary server |
| 2027-01-02 | + AUD-020 fixes | Unit (`npm test`) | 931 | 0 | 0 | 89 files |
| 2027-01-02 | + AUD-020 fixes | Lint, types, `npm run build` | 3 | 0 | 0 | |
| 2027-01-02 | + TASK-081 | Browser (`npm run test:e2e`), demo (`npm run demo:test`) | 2 | 0 | 0 | Docker closed. "+ TASK-081" means `6bcc212` plus MIG-010 and TASK-081 |
| 2027-01-02 | + TASK-081 | Database (`npm run test:db`) | 129 | 0 | 0 | |
| 2027-01-02 | + TASK-081 | Unit (`npm test`) | 907 | 0 | 0 | 7 new |
| 2027-01-02 | + TASK-081 | Lint, types, `npm run build` | 3 | 0 | 0 | |
| 2027-01-02 | + TASK-079 | Browser (`npm run test:e2e`) | 1 | 0 | 0 | |
| 2027-01-02 | + TASK-079 | Database (`npm run test:db`) | 129 | 0 | 0 | 24 new |
| 2027-01-02 | + TASK-079 | Unit (`npm test`) | 900 | 0 | 0 | |
| 2027-01-02 | + TASK-079 | Lint, types, `npm run build` | 3 | 0 | 0 | |
| 2027-01-02 | + TASK-078 | Browser (`npm run test:e2e`), run 2 | 1 | 0 | 0 | Same source as run 1 |
| 2027-01-02 | + TASK-078 | Browser, run 1 | 0 | Not started | 0 | The computer's disk was full (`ENOSPC`), so its build stopped; no test ran |
| 2027-01-02 | + TASK-078 | Database (`npm run test:db`) | 105 | 0 | 0 | 6 new |
| 2027-01-02 | + TASK-078 | Unit (`npm test`) | 898 | 0 | 0 | |
| 2027-01-02 | + TASK-078 | Lint, types, `npm run build` | 3 | 0 | 0 | |
| 2027-01-02 | + TASK-077 | Unit (`npm test`), run 2 | 898 | 0 | 0 | 86 files, computer busy |
| 2027-01-02 | + TASK-077 | Unit (`npm test`), run 1 | 897 | 1 | 0 | `user-nav.test.tsx` passed the 5 s limit, computer overloaded. Limit raised, see AUD-013 |
| 2027-01-02 | + TASK-077 | Database (`npm run test:db`) | 99 | 0 | 0 | |
| 2027-01-02 | + TASK-077 | Lint, types, `npm run build` | 3 | 0 | 0 | Browser test not repeated: only tests changed |
| 2027-01-02 | + TASK-075 | Browser (`npm run test:e2e`) | 1 | 0 | 0 | 1.2 min with the build |
| 2027-01-02 | + TASK-075 | Database (`npm run test:db`) | 95 | 0 | 0 | 25 new |
| 2027-01-02 | + TASK-075 | Unit (`npm test`) | 892 | 0 | 0 | 85 files |
| 2027-01-02 | + TASK-075 | Lint, types, `npm run build` | 3 | 0 | 0 | "+ TASK-075" means "+ TASK-073" below plus TASK-075 |
| 2027-01-02 | + TASK-073 | Browser (`npm run test:e2e`), three runs | 1 | 0 | 0 | 69, 63 and 51 s with the build, run alone |
| 2027-01-02 | + TASK-073 | Database (`npm run test:db`), three runs | 70 | 0 | 0 | Lint and types ran beside them |
| 2027-01-02 | + TASK-073 | Unit (`npm test`) | 892 | 0 | 0 | 85 files |
| 2027-01-02 | + TASK-073 | Lint, types, `npm run build` | 3 | 0 | 0 | "+ TASK-073" means "+ TASK-006" below plus TASK-073 |
| 2027-01-02 | + TASK-006 | `tests/db/password-reset.test.ts`, before the fix, two runs | 3 | 1 | 0 | 5 s limit passed. → TASK-073 |
| 2027-01-02 | + TASK-006 | Browser (`npm run test:e2e`) | 1 | 0 | 0 | Run alone |
| 2027-01-02 | + TASK-006 | Unit, run 2 (`npm test`) | 892 | 0 | 0 | 85 files, run alone |
| 2027-01-02 | + TASK-006 | Unit, run 1 | 795 | 7 files not started | 0 | Computer overloaded by other programs: test workers timed out, no check failed. Same cause as TASK-073 |
| 2027-01-02 | + TASK-006 | Database (`npm run test:db`) | 70 | 0 | 0 | |
| 2027-01-02 | + TASK-006 | Lint, types, `npm run build` | 3 | 0 | 0 | "+ TASK-006" means `cdb8660` + TASK-072 + TASK-006 |
| 2027-01-02 | `cdb8660` + TASK-072 | Browser (`npm run test:e2e`) | 1 | 0 | 0 | Run alone; includes sending and approving a slip |
| 2027-01-02 | `cdb8660` + TASK-072 | Database (`npm run test:db`) | 70 | 0 | 0 | Run alone. The 4 new parallel tests failed before the fix |
| 2027-01-02 | `cdb8660` + TASK-072 | Unit (`npm test`) | 859 | 0 | 0 | 84 files |
| 2027-01-02 | `cdb8660` + TASK-072 | Lint, types, `npm run build` | 3 | 0 | 0 | |
| 2027-01-02 | `36bb91e` + TASK-005 | Browser (`npm run test:e2e`) | 1 | 0 | 0 | 10 min, run alone |
| 2027-01-02 | `36bb91e` + TASK-005 | Unit (`npm test`) | 859 | 0 | 0 | 84 files |
| 2027-01-02 | `36bb91e` + TASK-005 | Lint, types, `npm run build` | 3 | 0 | 0 | Database tests not repeated: no query, action or schema changed |
| 2027-01-02 | TASK-004 state | Browser, run 2 (`npm run test:e2e`) | 1 | 0 | 0 | 6.8 min, run alone. Includes the new 404 step |
| 2027-01-02 | TASK-004 state | Browser, run 1 (`npm run test:e2e`) | 0 | 1 | 0 | Sign-out passed the 60 s limit while the development server compacted its cache (25 s). → TASK-073 |
| 2027-01-02 | TASK-004 state | Database (`npm run test:db`) | 65 | 0 | 0 | Three passes in a row, alone. Before that one 5 s timeout while other suites ran → TASK-073 |
| 2027-01-02 | TASK-004 state | Unit (`npm test`) | 834 | 0 | 0 | 83 files |
| 2027-01-02 | TASK-004 state | Lint, types, `npm run build` | 3 | 0 | 0 | |
| 2027-01-01 | `a378c90` + TASK-002 | All of the above, `npm ci`, `npm audit` | All | 0 | 0 | Unit 820, database 65, browser 1 |
| 2027-01-01 | `cd20784` | GitHub checks | All | 0 | 0 | |

Older results are in the linked reports.

## 5. Recommended next audit steps

1. When the deploy workflow is first used: read that run.
2. Booking journey from request to handover, never audited as a whole.
3. Contrast and screen reader check of the shop, cart and checkout.
4. With TASK-008: everything that needs a hosted database.
